import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { exclusionViolation, isUniqueViolation } from '../common/db-errors';
import { PaymentDto, toPaymentDto } from '../payments/dto/payment.dto';
import { PaymentClient, PaymentServiceUnavailableError } from '../payments/payment-client.service';
import { User } from '../users/entities/user.entity';
import { overlapConflict } from './booking-conflicts';
import { ExtensionDto } from './dto/booking.dto';
import { BookingExtension } from './entities/booking-extension.entity';
import { Booking } from './entities/booking.entity';
import { ExtensionQuote, applyExtension, extensionPaymentItems, quoteExtension } from './pricing/extension';
import { extensionPaymentDeadline, PaymentSyncService } from './payment-sync/payment-sync.service';

const ACTIVE = ['pending_payment', 'confirmed', 'in_progress'] as const;

/**
 * POST /bookings/:id/extend. Checks the next reservation of the car (and of the
 * driver) first and answers 409 with maxExtendableUntil when the new end passes
 * it. Otherwise applies the new end date at once (exclusion constraints are the
 * race-safe backstop), records a booking_extensions row and creates an
 * extension payment for the extra days only. If that payment expires or fails,
 * PaymentSyncService reverts the end date and totals.
 */
@Injectable()
export class ExtensionsService {
  private readonly logger = new Logger(ExtensionsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly payments: PaymentClient,
    private readonly paymentSync: PaymentSyncService,
  ) {}

  async extend(owned: Booking, newEndIso: string): Promise<{ extension: BookingExtension; payment: PaymentDto | null }> {
    assertExtendable(owned.status);
    const newEnd = new Date(newEndIso);
    if (newEnd.getTime() <= Date.now()) throw new BadRequestException(['newEndDate must be in the future']);
    this.quote(owned, newEnd); // friendly 400 before taking locks
    await this.assertNoPendingExtension(owned.id);

    let extension: BookingExtension;
    try {
      extension = await this.dataSource.transaction(async (m) => {
        const booking = await m.findOneOrFail(Booking, { where: { id: owned.id }, lock: { mode: 'pessimistic_write' } });
        assertExtendable(booking.status);
        const q = this.quote(booking, newEnd);
        await this.assertFitsBeforeNextReservation(m, booking, newEnd);

        Object.assign(booking, applyExtension(booking, q));
        await m.save(booking);
        const ext = await m.save(
          m.create(BookingExtension, {
            bookingId: booking.id,
            previousEndDate: q.previousEndDate,
            newEndDate: q.newEndDate,
            extraDays: q.extraDays,
            extraAmount: q.extraAmount,
            status: 'pending_payment',
          }),
        );
        ext.orderId = `${booking.bookingCode}-X${ext.id}`;
        return m.save(ext);
      });
    } catch (err) {
      const constraint = exclusionViolation(err);
      if (constraint) throw overlapConflict(constraint);
      if (isUniqueViolation(err, 'booking_extensions_one_pending')) throw pendingConflict(null);
      throw err;
    }
    this.logger.log(
      `Booking ${owned.bookingCode} extended to ${extension.newEndDate.toISOString()} (+${extension.extraDays} d, ${extension.orderId})`,
    );

    let payment: PaymentDto | null = null;
    try {
      payment = await this.requestPayment(owned, extension);
    } catch (err) {
      if (!(err instanceof PaymentServiceUnavailableError)) throw err;
      this.logger.warn(`Extension ${extension.orderId} created without payment: ${err.message}`);
    }
    return { extension, payment };
  }

  /** The pending extension of a booking, if any (for POST /bookings/:id/pay). */
  pending(bookingId: number): Promise<BookingExtension | null> {
    return this.dataSource.getRepository(BookingExtension).findOneBy({ bookingId, status: 'pending_payment' });
  }

  /** (Re)opens the payment of a pending extension. Idempotent by order id. */
  async pay(booking: Booking, ext: BookingExtension): Promise<PaymentDto> {
    if (extensionPaymentDeadline(ext).getTime() <= Date.now()) {
      throw new ConflictException('The payment window of this extension has closed; it will be reverted.');
    }
    return this.requestPayment(booking, ext);
  }

  async forBookings(bookingIds: number[]): Promise<Map<number, BookingExtension[]>> {
    const map = new Map<number, BookingExtension[]>();
    if (bookingIds.length === 0) return map;
    const rows = await this.dataSource
      .getRepository(BookingExtension)
      .find({ where: { bookingId: In(bookingIds) }, order: { createdAt: 'ASC', id: 'ASC' } });
    for (const row of rows) map.set(row.bookingId, [...(map.get(row.bookingId) ?? []), row]);
    return map;
  }

  async latest(bookingId: number): Promise<BookingExtension | null> {
    return this.dataSource
      .getRepository(BookingExtension)
      .findOne({ where: { bookingId }, order: { createdAt: 'DESC', id: 'DESC' } });
  }

  // --------------------------------------------------------------- helpers

  private quote(booking: Booking, newEnd: Date): ExtensionQuote {
    try {
      return quoteExtension(booking, newEnd);
    } catch (err) {
      throw new BadRequestException([err.message]);
    }
  }

  /** One unpaid extension at a time. Refreshes it first: it may just have been paid or expired. */
  private async assertNoPendingExtension(bookingId: number): Promise<void> {
    const pending = await this.pending(bookingId);
    if (!pending) return;
    try {
      const { extension } = await this.paymentSync.syncExtension(pending);
      if (extension.status !== 'pending_payment') return;
    } catch (err) {
      if (!(err instanceof PaymentServiceUnavailableError)) throw err;
    }
    throw pendingConflict(pending.orderId);
  }

  /** The next active booking of the car (and of the driver) starting at or after the current end. */
  private async assertFitsBeforeNextReservation(m: EntityManager, booking: Booking, newEnd: Date): Promise<void> {
    const next = async (column: 'car_id' | 'driver_id', id: number): Promise<Date | null> => {
      const row = await m
        .createQueryBuilder(Booking, 'b')
        .select('MIN(b.start_date)', 'next')
        .where(`b.${column} = :id`, { id })
        .andWhere('b.id <> :bookingId', { bookingId: booking.id })
        .andWhere('b.status IN (:...active)', { active: ACTIVE })
        .andWhere('b.start_date >= CAST(:end AS timestamptz)', { end: booking.endDate.toISOString() })
        .getRawOne<{ next: Date | null }>();
      return row?.next ? new Date(row.next) : null;
    };

    const carNext = await next('car_id', booking.carId);
    const driverNext = booking.driverId ? await next('driver_id', booking.driverId) : null;
    const limits = [
      carNext && { until: carNext, reason: 'next_reservation', who: 'This car is reserved by someone else' },
      driverNext && { until: driverNext, reason: 'driver_unavailable', who: 'Your driver has another trip' },
    ].filter((l): l is { until: Date; reason: string; who: string } => !!l);
    const first = limits.sort((a, b) => a.until.getTime() - b.until.getTime())[0];
    if (!first || newEnd.getTime() <= first.until.getTime()) return;

    const canExtend = first.until.getTime() > booking.endDate.getTime();
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      reason: first.reason,
      maxExtendableUntil: first.until.toISOString(),
      message: canExtend
        ? `${first.who} from ${first.until.toISOString()}. You can extend until then at the latest.`
        : `${first.who} right after your rental, so it cannot be extended.`,
    });
  }

  private async requestPayment(booking: Booking, ext: BookingExtension): Promise<PaymentDto> {
    const car = booking.car;
    const user = await this.dataSource.getRepository(User).findOneByOrFail({ id: booking.userId });
    const extraRental = booking.dailyPrice * ext.extraDays;
    const q: ExtensionQuote = {
      previousEndDate: ext.previousEndDate,
      newEndDate: ext.newEndDate,
      extraDays: ext.extraDays,
      totalDays: booking.days,
      extraRental,
      extraDriverFee: ext.extraAmount - extraRental,
      extraAmount: ext.extraAmount,
    };
    const remaining = Math.ceil((extensionPaymentDeadline(ext).getTime() - Date.now()) / 60_000);
    const view = await this.payments.create({
      orderId: ext.orderId!,
      bookingId: booking.id,
      purpose: 'extension',
      items: extensionPaymentItems(`${car.brand} ${car.model}`, q),
      customer: { firstName: user.name, email: user.email, phone: user.phoneNumber },
      expiryMinutes: Math.max(5, remaining),
    });
    return toPaymentDto(view);
  }
}

function assertExtendable(status: Booking['status']): void {
  if (status === 'confirmed' || status === 'in_progress') return;
  throw new ConflictException(
    status === 'pending_payment'
      ? 'Pay for the booking first; a booking can be extended once it is confirmed.'
      : `This booking is ${status.replace('_', ' ')} and cannot be extended`,
  );
}

function pendingConflict(orderId: string | null): ConflictException {
  return new ConflictException({
    statusCode: 409,
    error: 'Conflict',
    reason: 'extension_pending',
    orderId,
    message: 'There is already an unpaid extension. Pay it with POST /bookings/:id/pay or wait until it expires.',
  });
}

export function toExtensionDto(e: BookingExtension): ExtensionDto {
  return {
    id: e.id,
    orderId: e.orderId,
    previousEndDate: e.previousEndDate,
    newEndDate: e.newEndDate,
    extraDays: e.extraDays,
    extraAmount: e.extraAmount,
    status: e.status,
    paymentExpiresAt: extensionPaymentDeadline(e),
    createdAt: e.createdAt,
  };
}
