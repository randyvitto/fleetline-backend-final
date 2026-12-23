import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ClientProxy } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import {
  CreatePaymentRequest,
  MAIN_API_SERVICE,
  PaymentEvents,
  PaymentReceipt,
  PaymentStatus,
  PaymentStatusChangedEvent,
  PaymentView,
} from '@app/shared';
import { randomUUID } from 'node:crypto';
import { timeout } from 'rxjs';
import { DataSource, LessThan, Repository } from 'typeorm';
import { PAYMENT_CONFIG, PaymentConfig } from '../config/payment.config';
import { MidtransClient, MidtransError } from '../midtrans/midtrans.client';
import {
  grossAmount,
  mapMidtransStatus,
  MidtransTransaction,
  verifySignature,
} from '../midtrans/midtrans.utils';
import { canTransition } from './payment-status';
import { validateCreatePaymentRequest } from './payment-validation';
import { Payment } from './payment.entity';

/** Pending orders are only expired this long after expires_at (clock skew, late Snap). */
const EXPIRY_GRACE_MS = 60_000;
const CRON_BATCH = 50;

type StatusSource = 'notification' | 'status_api' | 'expiry' | 'mock';

interface StatusDetails {
  source: StatusSource;
  transaction?: MidtransTransaction;
  paymentType?: string;
  transactionId?: string;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectRepository(Payment) private readonly payments: Repository<Payment>,
    private readonly dataSource: DataSource,
    private readonly midtrans: MidtransClient,
    @Inject(MAIN_API_SERVICE) private readonly mainApi: ClientProxy,
    @Inject(PAYMENT_CONFIG) private readonly config: PaymentConfig,
  ) {}

  // ---------------------------------------------------------------- create

  /**
   * Idempotent by orderId: a second call returns the stored order. If an
   * earlier attempt saved the row but Snap failed (no token yet), Snap is
   * retried with a fresh expiry.
   */
  async create(req: CreatePaymentRequest): Promise<PaymentView> {
    const errors = validateCreatePaymentRequest(req);
    if (errors.length) throw new BadRequestException(errors.join('; '));

    let payment = await this.payments.findOne({ where: { orderId: req.orderId } });
    if (payment && payment.bookingId !== req.bookingId) {
      throw new ConflictException(`orderId ${req.orderId} belongs to another booking`);
    }
    if (payment?.snapToken) return this.toView(payment);

    const expiryMinutes = Math.max(5, req.expiryMinutes ?? this.config.windowMinutes);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60_000);

    if (!payment) {
      payment = await this.insertOrLoad({
        orderId: req.orderId,
        bookingId: req.bookingId,
        purpose: req.purpose,
        amount: grossAmount(req.items),
        items: req.items,
        status: 'pending',
        expiresAt,
        environment: this.midtrans.environment,
      });
      if (payment.snapToken) return this.toView(payment);
    }
    if (payment.status !== 'pending') return this.toView(payment);

    try {
      const snap = await this.midtrans.createTransaction({
        orderId: payment.orderId,
        items: payment.items,
        customer: req.customer,
        expiryMinutes,
      });
      payment.snapToken = snap.token;
      payment.redirectUrl = snap.redirectUrl;
      payment.expiresAt = expiresAt;
      payment = await this.payments.save(payment);
    } catch (err) {
      throw this.translateMidtransError(err);
    }
    this.logger.log(`Created ${payment.environment} payment ${payment.orderId} (${payment.amount} IDR)`);
    return this.toView(payment);
  }

  private async insertOrLoad(values: Partial<Payment>): Promise<Payment> {
    try {
      return await this.payments.save(this.payments.create(values));
    } catch (err) {
      // Concurrent create with the same orderId: the other insert won.
      if (err?.code === '23505') {
        return this.payments.findOneOrFail({ where: { orderId: values.orderId } });
      }
      throw err;
    }
  }

  // ------------------------------------------------------------------ read

  async get(orderId: string): Promise<PaymentView> {
    return this.toView(await this.findOrFail(orderId));
  }

  async listByBooking(bookingId: number): Promise<PaymentView[]> {
    const rows = await this.payments.find({ where: { bookingId }, order: { createdAt: 'ASC' } });
    return rows.map((p) => this.toView(p));
  }

  // --------------------------------------------------------------- refresh

  /**
   * Pulls the truth from Midtrans (status API) and applies it, then expires
   * the order if it is still pending past its window. Throws 503 when
   * Midtrans is unreachable, in which case nothing is expired.
   */
  async refresh(orderId: string): Promise<PaymentView> {
    let payment = await this.findOrFail(orderId);
    if (payment.status === 'paid') return this.toView(payment);

    if (!this.midtrans.isMock && payment.snapToken) {
      let tx: MidtransTransaction | null;
      try {
        tx = await this.midtrans.getStatus(orderId);
      } catch (err) {
        throw this.translateMidtransError(err);
      }
      const mapped = tx ? mapMidtransStatus(tx.transaction_status, tx.fraud_status) : null;
      if (tx && mapped) {
        payment = await this.applyStatus(orderId, mapped, { source: 'status_api', transaction: tx });
      }
    }

    if (payment.status === 'pending' && payment.expiresAt.getTime() + EXPIRY_GRACE_MS < Date.now()) {
      payment = await this.applyStatus(orderId, 'expired', { source: 'expiry' });
    }
    return this.toView(payment);
  }

  /** Cron: refresh every overdue pending order; stop the round if Midtrans is down. */
  async expireOverdue(): Promise<number> {
    const overdue = await this.payments.find({
      where: { status: 'pending', expiresAt: LessThan(new Date(Date.now() - EXPIRY_GRACE_MS)) },
      order: { expiresAt: 'ASC' },
      take: CRON_BATCH,
    });
    let processed = 0;
    for (const p of overdue) {
      try {
        await this.refresh(p.orderId);
        processed++;
      } catch (err) {
        this.logger.warn(`Expiry round stopped at ${p.orderId}: ${err.message}`);
        break;
      }
    }
    return processed;
  }

  // -------------------------------------------------------------- webhook

  async handleNotification(body: Partial<MidtransTransaction>): Promise<{ ok: true; result: string }> {
    const { signatureKey, serverKey } = this.config.midtrans;
    if (!verifySignature(body, [signatureKey, serverKey])) {
      this.logger.warn(`Rejected notification with invalid signature for ${String(body?.order_id)}`);
      throw new ForbiddenException('Invalid signature');
    }
    const tx = body as MidtransTransaction;
    const payment = await this.payments.findOne({ where: { orderId: tx.order_id } });
    if (!payment) {
      // E.g. the dashboard "test notification" button: acknowledge so Midtrans stops retrying.
      this.logger.warn(`Notification for unknown order ${tx.order_id}`);
      return { ok: true, result: 'unknown_order' };
    }
    if (Math.round(Number(tx.gross_amount)) !== payment.amount) {
      this.logger.warn(`Notification amount mismatch for ${tx.order_id}: ${tx.gross_amount} vs ${payment.amount}`);
      return { ok: true, result: 'amount_mismatch' };
    }
    const mapped = mapMidtransStatus(tx.transaction_status, tx.fraud_status);
    if (!mapped) {
      payment.lastNotification = tx;
      await this.payments.save(payment);
      this.logger.log(`Ignored ${tx.transaction_status} notification for ${tx.order_id}`);
      return { ok: true, result: 'ignored' };
    }
    const updated = await this.applyStatus(tx.order_id, mapped, { source: 'notification', transaction: tx });
    return { ok: true, result: updated.status };
  }

  // ----------------------------------------------------------------- mock

  async mockPay(orderId: string): Promise<PaymentView> {
    this.assertMock();
    const p = await this.applyStatus(orderId, 'paid', {
      source: 'mock',
      paymentType: 'mock',
      transactionId: `mock-${randomUUID()}`,
    });
    return this.toView(p);
  }

  async mockExpire(orderId: string): Promise<PaymentView> {
    this.assertMock();
    return this.toView(await this.applyStatus(orderId, 'expired', { source: 'mock' }));
  }

  assertMock(): void {
    if (!this.midtrans.isMock) throw new NotFoundException();
  }

  // ------------------------------------------------------- status changes

  /**
   * Single place where status changes: row lock, transition rules, receipt on
   * paid, then (after commit) the payment.status_changed event to main-api.
   * Re-applying the same status is a no-op, so both the webhook and refresh
   * can deliver it safely.
   */
  private async applyStatus(orderId: string, next: PaymentStatus, details: StatusDetails): Promise<Payment> {
    const result = await this.dataSource.transaction(async (manager) => {
      const payment = await manager.findOne(Payment, {
        where: { orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) throw new NotFoundException(`Payment ${orderId} not found`);

      if (details.transaction) payment.lastNotification = details.transaction;
      const previous = payment.status;
      if (!canTransition(previous, next)) {
        if (details.transaction) await manager.save(payment);
        return { payment, previous, changed: false };
      }

      payment.status = next;
      if (next === 'paid') {
        payment.paidAt = parseMidtransTime(details.transaction?.settlement_time) ?? new Date();
        payment.paymentType = details.transaction?.payment_type ?? details.paymentType ?? null;
        payment.transactionId = details.transaction?.transaction_id ?? details.transactionId ?? null;
        payment.receipt = this.buildReceipt(payment);
      }
      return { payment: await manager.save(payment), previous, changed: true };
    });

    const { payment, previous, changed } = result;
    if (changed) {
      this.logger.log(`Payment ${orderId}: ${previous} -> ${payment.status} (${details.source})`);
      if (previous !== 'pending' && payment.status === 'paid') {
        this.logger.warn(`Late payment for ${orderId} after it was ${previous}; main-api must flag a manual refund`);
      }
      this.emitStatusChanged({
        orderId: payment.orderId,
        bookingId: payment.bookingId,
        purpose: payment.purpose,
        previousStatus: previous,
        status: payment.status,
        amount: payment.amount,
        paidAt: payment.paidAt?.toISOString() ?? null,
        occurredAt: new Date().toISOString(),
      });
    }
    return payment;
  }

  /** Fire-and-forget: if main-api is down the event is lost and `refresh` catches up later. */
  private emitStatusChanged(event: PaymentStatusChangedEvent): void {
    this.mainApi
      .emit(PaymentEvents.STATUS_CHANGED, event)
      .pipe(timeout(5_000))
      .subscribe({
        error: (err) =>
          this.logger.warn(`Could not emit ${PaymentEvents.STATUS_CHANGED} for ${event.orderId}: ${err.message}`),
      });
  }

  private buildReceipt(p: Payment): PaymentReceipt {
    return {
      receiptNumber: `RCPT-${p.orderId}`,
      orderId: p.orderId,
      bookingId: p.bookingId,
      purpose: p.purpose,
      items: p.items,
      amount: p.amount,
      paymentType: p.paymentType,
      transactionId: p.transactionId,
      paidAt: (p.paidAt ?? new Date()).toISOString(),
      environment: p.environment,
    };
  }

  // -------------------------------------------------------------- helpers

  private async findOrFail(orderId: string): Promise<Payment> {
    const payment = await this.payments.findOne({ where: { orderId } });
    if (!payment) throw new NotFoundException(`Payment ${orderId} not found`);
    return payment;
  }

  private translateMidtransError(err: unknown): Error {
    if (!(err instanceof MidtransError)) return err as Error;
    this.logger.warn(err.message);
    return err.httpStatus
      ? new BadGatewayException(err.message)
      : new ServiceUnavailableException(err.message);
  }

  toView(p: Payment): PaymentView {
    return {
      orderId: p.orderId,
      bookingId: p.bookingId,
      purpose: p.purpose,
      amount: p.amount,
      items: p.items,
      status: p.status,
      snapToken: p.snapToken,
      redirectUrl: p.redirectUrl,
      expiresAt: p.expiresAt.toISOString(),
      paidAt: p.paidAt?.toISOString() ?? null,
      paymentType: p.paymentType,
      environment: p.environment,
      receipt: p.receipt,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  }
}

/** Midtrans timestamps are "YYYY-MM-DD HH:mm:ss" in Asia/Jakarta (UTC+7, no DST). */
export function parseMidtransTime(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value.replace(' ', 'T')}+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}
