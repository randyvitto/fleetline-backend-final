import { HttpException, Injectable, Logger } from '@nestjs/common';
import { paymentWindowMinutes, type PaymentPurpose, type PaymentStatus, type PaymentView } from '@app/shared';
import { DataSource, EntityManager } from 'typeorm';
import type { NotificationType } from '../../common/enums';
import { NotificationsService } from '../../notifications/notifications.service';
import { PaymentClient, PaymentServiceUnavailableError } from '../../payments/payment-client.service';
import { BookingExtension } from '../entities/booking-extension.entity';
import { Booking } from '../entities/booking.entity';
import { revertExtension } from '../pricing/extension';
import { extensionEffect } from './extension-effect';
import { paymentEffect } from './payment-effect';

/** An extension must be paid within the same window as a booking, counted from its creation. */
export function extensionPaymentDeadline(ext: Pick<BookingExtension, 'createdAt'>): Date {
  return new Date(ext.createdAt.getTime() + paymentWindowMinutes() * 60_000);
}

export interface PaymentUpdate {
  orderId: string;
  bookingId: number;
  purpose: PaymentPurpose;
  status: PaymentStatus;
}

/**
 * Applies payment status to bookings. Two paths call it (events can be lost):
 * the payment.status_changed event, and an explicit refresh (GET payment,
 * cancel, expiry cron). Each change runs in a transaction with the booking row
 * locked (pessimistic_write), and paymentEffect() makes repeats harmless.
 */
@Injectable()
export class PaymentSyncService {
  private readonly logger = new Logger(PaymentSyncService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly payments: PaymentClient,
    private readonly notifications: NotificationsService,
  ) {}

  /** Returns the booking after the update (or null if it does not exist). */
  async apply(update: PaymentUpdate, source: string): Promise<Booking | null> {
    let notice: NotificationType | null = null;
    const result = await this.dataSource.transaction(async (m) => {
      if (update.purpose === 'extension') return this.applyToExtension(m, update, source);
      const booking = await m.findOne(Booking, {
        where: { id: update.bookingId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!booking) {
        this.logger.warn(`Payment ${update.orderId} (${source}) refers to unknown booking ${update.bookingId}`);
        return null;
      }
      if (booking.bookingCode !== update.orderId) {
        this.logger.warn(`Payment ${update.orderId} (${source}) does not belong to booking ${booking.bookingCode}`);
        return booking;
      }

      switch (paymentEffect(booking.status, update.status)) {
        case 'confirm':
          booking.status = 'confirmed';
          booking.depositStatus = 'held';
          await m.save(booking);
          this.logger.log(`Booking ${booking.bookingCode} confirmed: payment paid (${source})`);
          notice = 'booking_confirmed';
          break;
        case 'expire':
          booking.status = 'expired';
          await m.save(booking);
          this.logger.log(`Booking ${booking.bookingCode} expired: payment ${update.status} (${source})`);
          notice = 'payment_expired';
          break;
        case 'manual_refund':
          this.logger.error(
            `MANUAL REFUND NEEDED: payment ${update.orderId} was paid but booking ${booking.bookingCode} ` +
              `is already ${booking.status} (${source}). The booking is not reactivated.`,
          );
          break;
        case 'none':
          break;
      }
      return booking;
    });
    // After commit; a failed notification never undoes a payment.
    if (notice && result) await this.notifySafely(result.id, notice);
    return result;
  }

  private async notifySafely(bookingId: number, type: NotificationType): Promise<void> {
    try {
      await this.notifications.notify(bookingId, type);
    } catch (err) {
      this.logger.error(`Could not create ${type} notification for booking ${bookingId}: ${err.message}`);
    }
  }

  /**
   * Asks payment-service for the latest status of the booking's payment
   * (refresh polls Midtrans) and applies it. payment is null when no payment
   * was ever created (payment-service answers 404). Throws
   * PaymentServiceUnavailableError when payment-service is unreachable.
   */
  async syncBooking(booking: Booking): Promise<{ booking: Booking; payment: PaymentView | null }> {
    let payment: PaymentView;
    try {
      payment =
        booking.status === 'pending_payment'
          ? await this.payments.refresh(booking.bookingCode)
          : await this.payments.get(booking.bookingCode);
    } catch (err) {
      if (err instanceof PaymentServiceUnavailableError) throw err;
      if (err instanceof HttpException && err.getStatus() === 404) return { booking, payment: null };
      throw err;
    }
    const updated = await this.apply(
      { orderId: payment.orderId, bookingId: payment.bookingId, purpose: payment.purpose, status: payment.status },
      'refresh',
    );
    return { booking: updated ?? booking, payment };
  }

  /** Extension payment: lock booking then extension (same order everywhere: no deadlocks). */
  private async applyToExtension(m: EntityManager, update: PaymentUpdate, source: string): Promise<Booking | null> {
    const booking = await m.findOne(Booking, { where: { id: update.bookingId }, lock: { mode: 'pessimistic_write' } });
    const ext = await m.findOne(BookingExtension, { where: { orderId: update.orderId }, lock: { mode: 'pessimistic_write' } });
    if (!booking || !ext || ext.bookingId !== booking.id) {
      this.logger.warn(`Extension payment ${update.orderId} (${source}) matches no extension of booking ${update.bookingId}`);
      return booking;
    }

    switch (extensionEffect(ext.status, update.status)) {
      case 'mark_paid':
        ext.status = 'paid';
        await m.save(ext);
        this.logger.log(`Extension ${ext.orderId} paid: ${booking.bookingCode} now ends ${booking.endDate.toISOString()} (${source})`);
        break;
      case 'revert':
        ext.status = 'expired';
        await m.save(ext);
        // Only one extension can be pending and it is always the latest, so the
        // booking still ends at its newEndDate unless something else moved it.
        if (booking.endDate.getTime() === ext.newEndDate.getTime()) {
          Object.assign(booking, revertExtension(booking, ext));
          await m.save(booking);
          this.logger.log(`Extension ${ext.orderId} ${update.status}: ${booking.bookingCode} end date reverted (${source})`);
        } else {
          this.logger.warn(`Extension ${ext.orderId} ${update.status}, but ${booking.bookingCode} end date moved: not reverted`);
        }
        break;
      case 'manual_refund':
        this.logger.error(
          `MANUAL REFUND NEEDED: extension payment ${update.orderId} was paid after the extension of ` +
            `${booking.bookingCode} had been reverted (${source}). The extension is not re-applied.`,
        );
        break;
      case 'none':
        break;
    }
    return booking;
  }

  /** Like syncBooking, for one extension. payment is null when it was never created. */
  async syncExtension(ext: BookingExtension): Promise<{ extension: BookingExtension; payment: PaymentView | null }> {
    if (!ext.orderId) return { extension: ext, payment: null };
    let payment: PaymentView;
    try {
      payment =
        ext.status === 'pending_payment' ? await this.payments.refresh(ext.orderId) : await this.payments.get(ext.orderId);
    } catch (err) {
      if (err instanceof PaymentServiceUnavailableError) throw err;
      if (err instanceof HttpException && err.getStatus() === 404) return { extension: ext, payment: null };
      throw err;
    }
    await this.apply(
      { orderId: payment.orderId, bookingId: payment.bookingId, purpose: 'extension', status: payment.status },
      'refresh',
    );
    const extension = await this.dataSource.getRepository(BookingExtension).findOneByOrFail({ id: ext.id });
    return { extension, payment };
  }

  /**
   * Expiry cron. For every pending booking past its payment window: refresh
   * first, so a paid booking is never expired. A payment still pending at
   * payment-service is left alone (it may have a slightly later Snap expiry;
   * payment-service expires it and we follow). No payment at all -> expired.
   * payment-service unreachable -> skip the whole round.
   */
  async expireOverdue(): Promise<number> {
    const overdue = await this.dataSource
      .getRepository(Booking)
      .createQueryBuilder('b')
      .where(`b.status = 'pending_payment'`)
      .andWhere('b.paymentExpiresAt <= now()')
      .orderBy('b.paymentExpiresAt', 'ASC')
      .getMany();

    let expired = 0;
    for (const booking of overdue) {
      try {
        const { booking: after, payment } = await this.syncBooking(booking);
        if (!payment) {
          if (await this.expireWithoutPayment(booking.id)) expired++;
        } else if (after.status === 'expired') {
          expired++;
        }
      } catch (err) {
        if (err instanceof PaymentServiceUnavailableError) {
          this.logger.warn('Payment service unreachable: skipping this expiry round');
          break;
        }
        this.logger.error(`Could not process overdue booking ${booking.bookingCode}: ${err.message}`);
      }
    }
    return expired;
  }

  /**
   * Same for extensions: unpaid past their window -> refresh; still pending at
   * payment-service -> leave it; never created -> revert. Returns how many were reverted.
   */
  async expireOverdueExtensions(): Promise<number> {
    const overdue = await this.dataSource
      .getRepository(BookingExtension)
      .createQueryBuilder('e')
      .where(`e.status = 'pending_payment'`)
      .andWhere(`e.createdAt <= now() - make_interval(mins => :mins)`, { mins: paymentWindowMinutes() })
      .orderBy('e.createdAt', 'ASC')
      .getMany();

    let reverted = 0;
    for (const ext of overdue) {
      try {
        const { extension, payment } = await this.syncExtension(ext);
        if (!payment && ext.orderId) {
          await this.apply({ orderId: ext.orderId, bookingId: ext.bookingId, purpose: 'extension', status: 'expired' }, 'cron, no payment');
          reverted++;
        } else if (extension.status === 'expired') {
          reverted++;
        }
      } catch (err) {
        if (err instanceof PaymentServiceUnavailableError) {
          this.logger.warn('Payment service unreachable: skipping this extension expiry round');
          break;
        }
        this.logger.error(`Could not process overdue extension ${ext.orderId}: ${err.message}`);
      }
    }
    return reverted;
  }

  private async expireWithoutPayment(bookingId: number): Promise<boolean> {
    const expired = await this.dataSource.transaction(async (m) => {
      const booking = await m.findOne(Booking, { where: { id: bookingId }, lock: { mode: 'pessimistic_write' } });
      if (booking?.status !== 'pending_payment' || !booking.paymentExpiresAt) return false;
      if (booking.paymentExpiresAt.getTime() > Date.now()) return false;
      booking.status = 'expired';
      await m.save(booking);
      this.logger.log(`Booking ${booking.bookingCode} expired: window closed, no payment was ever created`);
      return true;
    });
    if (expired) await this.notifySafely(bookingId, 'payment_expired');
    return expired;
  }
}
