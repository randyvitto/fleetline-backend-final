import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { paymentWindowMinutes } from '@app/shared';
import { DataSource, EntityManager } from 'typeorm';
import { Car } from '../cars/entities/car.entity';
import { exclusionViolation, isUniqueViolation } from '../common/db-errors';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { DocumentsService } from '../documents/documents.service';
import { DriversService } from '../drivers/drivers.service';
import { BookingReceiptsDto, PaymentDto, ReceiptDto, toPaymentDto } from '../payments/dto/payment.dto';
import { PaymentClient, PaymentServiceUnavailableError } from '../payments/payment-client.service';
import { User } from '../users/entities/user.entity';
import { generateBookingCode } from './booking-code';
import { overlapConflict } from './booking-conflicts';
import {
  AdminBookingDto,
  AdminBookingListQueryDto,
  BookingDto,
  BookingPaymentStatusDto,
  CreateBookingDto,
  CreateBookingResponseDto,
  ExtendBookingResponseDto,
} from './dto/booking.dto';
import { BookingExtension } from './entities/booking-extension.entity';
import { ExtensionsService, toExtensionDto } from './extensions.service';
import { Booking } from './entities/booking.entity';
import { PaymentSyncService } from './payment-sync/payment-sync.service';
import { bookingPaymentItems, computeQuote, quoteFromAmounts } from './pricing/quote';
import { RentalPeriod, validateRentalPeriod } from './pricing/rental-period';

const CODE_ATTEMPTS = 5;

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly documents: DocumentsService,
    private readonly drivers: DriversService,
    private readonly payments: PaymentClient,
    private readonly paymentSync: PaymentSyncService,
    private readonly extensions: ExtensionsService,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  // ---------------------------------------------------------------- create

  /**
   * Checks (friendly messages): period, car, paperwork (422), car free (409).
   * Then, in one transaction: auto-assign a driver, snapshot the quote and
   * insert as pending_payment. The exclusion constraints are the race-safe
   * backstop (23P01 -> 409). Finally asks payment-service for a Snap payment;
   * if it is down the booking is still returned with payment: null.
   */
  async create(userId: number, dto: CreateBookingDto): Promise<CreateBookingResponseDto> {
    const period = this.period(dto.startDate, dto.endDate);
    const withDriver = dto.withDriver ?? false;
    const car = await this.dataSource.getRepository(Car).findOne({ where: { id: dto.carId, isActive: true } });
    if (!car) throw new NotFoundException('Car not found');

    await this.documents.assertReadyToBook(userId, withDriver, period.end);
    if (!(await this.isCarFree(car.id, period))) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        reason: 'car_unavailable',
        message: 'This car is already booked for these dates. Pick other dates or another car.',
      });
    }

    const booking = await this.insertBooking(userId, car, period, withDriver);
    this.logger.log(`Booking ${booking.bookingCode} created for user ${userId} (car ${car.id})`);

    let payment: PaymentDto | null = null;
    try {
      payment = await this.requestPayment(booking, car);
    } catch (err) {
      if (!(err instanceof PaymentServiceUnavailableError)) throw err;
      this.logger.warn(`Booking ${booking.bookingCode} created without payment: ${err.message}`);
    }
    return { booking: await this.detail(userId, booking.id), payment };
  }

  private async insertBooking(userId: number, car: Car, period: RentalPeriod, withDriver: boolean): Promise<Booking> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.dataSource.transaction(async (m) => {
          let driverId: number | null = null;
          if (withDriver) {
            const driver = await this.drivers.findAvailableDriver(period.start, period.end, m);
            if (!driver) {
              throw new ConflictException({
                statusCode: 409,
                error: 'Conflict',
                reason: 'driver_unavailable',
                message: 'No driver is available for these dates. Try self-drive or other dates.',
              });
            }
            driverId = driver.id;
          }
          const quote = computeQuote(car, period.days, withDriver, this.config.driverDailyFee);
          return m.save(
            m.create(Booking, {
              bookingCode: generateBookingCode(),
              userId,
              carId: car.id,
              driverId,
              startDate: period.start,
              endDate: period.end,
              withDriver,
              days: quote.days,
              dailyPrice: quote.dailyPrice,
              rentalAmount: quote.rentalAmount,
              driverFee: quote.driverFee,
              depositAmount: quote.depositAmount,
              status: 'pending_payment',
              depositStatus: 'unpaid',
              paymentExpiresAt: new Date(Date.now() + paymentWindowMinutes() * 60_000),
            }),
          );
        });
      } catch (err) {
        const constraint = exclusionViolation(err);
        if (constraint) throw overlapConflict(constraint);
        if (isUniqueViolation(err, 'bookings_booking_code_key') && attempt < CODE_ATTEMPTS) continue;
        throw err;
      }
    }
  }

  // ------------------------------------------------------------------- pay

  /**
   * (Re)opens whatever is due: the booking payment while pending_payment, or
   * the payment of a pending extension. Idempotent: same order, same token.
   */
  async pay(userId: number, bookingId: number): Promise<PaymentDto> {
    const booking = await this.findOwned(userId, bookingId);
    if (booking.status === 'confirmed' || booking.status === 'in_progress') {
      const ext = await this.extensions.pending(booking.id);
      if (ext) return this.extensions.pay(booking, ext);
    }
    if (booking.status !== 'pending_payment') {
      throw new ConflictException(`This booking is ${booking.status.replace('_', ' ')}, there is nothing to pay`);
    }
    if (booking.paymentExpiresAt && booking.paymentExpiresAt.getTime() <= Date.now()) {
      throw new ConflictException('The payment window has closed. Please make a new booking.');
    }
    const car = await this.dataSource.getRepository(Car).findOneOrFail({ where: { id: booking.carId }, withDeleted: true });
    return this.requestPayment(booking, car);
  }

  private async requestPayment(booking: Booking, car: Car): Promise<PaymentDto> {
    const user = await this.dataSource.getRepository(User).findOneOrFail({ where: { id: booking.userId } });
    const quote = quoteFromAmounts(booking);
    const remainingMinutes = booking.paymentExpiresAt
      ? Math.ceil((booking.paymentExpiresAt.getTime() - Date.now()) / 60_000)
      : paymentWindowMinutes();
    const view = await this.payments.create({
      orderId: booking.bookingCode,
      bookingId: booking.id,
      purpose: 'booking',
      items: bookingPaymentItems(`${car.brand} ${car.model}`, quote),
      customer: { firstName: user.name, email: user.email, phone: user.phoneNumber },
      expiryMinutes: Math.max(5, remainingMinutes),
    });
    return toPaymentDto(view);
  }

  // --------------------------------------------------- payment status / receipt

  /**
   * What the payment screen polls. Refreshes from payment-service (which polls
   * Midtrans) and applies the result, so the booking is confirmed even if the
   * payment.status_changed event was lost.
   */
  async paymentStatus(userId: number, bookingId: number): Promise<BookingPaymentStatusDto> {
    const owned = await this.findOwned(userId, bookingId);
    const { booking, payment } = await this.paymentSync.syncBooking(owned);
    let latestExtension: BookingExtension | null = await this.extensions.latest(booking.id);
    let extensionPayment: PaymentDto | null = null;
    if (latestExtension) {
      const synced = await this.paymentSync.syncExtension(latestExtension);
      latestExtension = synced.extension;
      extensionPayment = synced.payment ? toPaymentDto(synced.payment) : null;
    }
    return {
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      bookingStatus: booking.status,
      depositStatus: booking.depositStatus,
      paymentExpiresAt: booking.paymentExpiresAt,
      payment: payment ? toPaymentDto(payment) : null,
      latestExtension: latestExtension ? toExtensionDto(latestExtension) : null,
      extensionPayment,
    };
  }

  /** Receipts of every paid payment of the booking (stored by payment-service, no Midtrans call). */
  async receipts(userId: number, bookingId: number): Promise<BookingReceiptsDto> {
    const booking = await this.findOwned(userId, bookingId);
    const payments = await this.payments.listByBooking(booking.id);
    const receipts: ReceiptDto[] = payments
      .filter((p) => p.status === 'paid' && p.receipt)
      .map((p) => {
        const r = p.receipt!;
        return {
          receiptNumber: r.receiptNumber,
          orderId: r.orderId,
          purpose: r.purpose,
          items: r.items,
          amount: r.amount,
          paymentType: r.paymentType,
          transactionId: r.transactionId,
          paidAt: r.paidAt,
          environment: r.environment,
        };
      })
      .sort((a, b) => (a.purpose === b.purpose ? a.paidAt.localeCompare(b.paidAt) : a.purpose === 'booking' ? -1 : 1));
    if (receipts.length === 0) throw new NotFoundException('No payment received for this booking yet');
    return {
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      carName: `${booking.car.brand} ${booking.car.model}`,
      startDate: booking.startDate,
      endDate: booking.endDate,
      receipts,
      totalPaid: receipts.reduce((sum, r) => sum + r.amount, 0),
    };
  }

  // ---------------------------------------------------------------- cancel

  /**
   * Customers may cancel only an unpaid (pending_payment) booking. Refreshes
   * the payment first so a booking that was just paid is not cancelled. If
   * payment-service is unreachable the cancel still goes through; a payment
   * arriving later is logged for a manual refund, never reactivated.
   */
  async cancel(userId: number, bookingId: number): Promise<BookingDto> {
    const owned = await this.findOwned(userId, bookingId);
    this.assertCancellable(owned.status);
    try {
      const { booking } = await this.paymentSync.syncBooking(owned);
      this.assertCancellable(booking.status);
    } catch (err) {
      if (!(err instanceof PaymentServiceUnavailableError)) throw err;
      this.logger.warn(`Cancelling ${owned.bookingCode} without a payment refresh: ${err.message}`);
    }

    await this.dataSource.transaction(async (m) => {
      const booking = await m.findOneOrFail(Booking, { where: { id: owned.id }, lock: { mode: 'pessimistic_write' } });
      this.assertCancellable(booking.status);
      booking.status = 'cancelled';
      await m.save(booking);
    });
    this.logger.log(`Booking ${owned.bookingCode} cancelled by user ${userId}`);
    return this.detail(userId, owned.id);
  }

  private assertCancellable(status: Booking['status']): void {
    if (status === 'pending_payment') return;
    throw new ConflictException(
      status === 'confirmed' || status === 'in_progress'
        ? 'This booking is already paid and cannot be cancelled here. Please contact the operator.'
        : `This booking is already ${status.replace('_', ' ')}`,
    );
  }

  // ---------------------------------------------------------------- extend

  async extend(userId: number, bookingId: number, newEndDate: string): Promise<ExtendBookingResponseDto> {
    const booking = await this.findOwned(userId, bookingId);
    const { extension, payment } = await this.extensions.extend(booking, newEndDate);
    return { booking: await this.detail(userId, booking.id), extension: toExtensionDto(extension), payment };
  }

  // ------------------------------------------------------------------ read

  async list(userId: number, status?: Booking['status']): Promise<BookingDto[]> {
    const bookings = await this.baseQuery(this.dataSource.manager)
      .where('b.userId = :userId', { userId })
      .andWhere(status ? 'b.status = :status' : '1=1', { status })
      .orderBy('b.createdAt', 'DESC')
      .getMany();
    const exts = await this.extensions.forBookings(bookings.map((b) => b.id));
    return bookings.map((b) => toBookingDto(b, exts.get(b.id)));
  }

  async detail(userId: number, bookingId: number): Promise<BookingDto> {
    const booking = await this.findOwned(userId, bookingId);
    const exts = await this.extensions.forBookings([booking.id]);
    return toBookingDto(booking, exts.get(booking.id));
  }

  /** Users only ever see their own bookings: someone else's id is a plain 404. */
  async findOwned(userId: number, bookingId: number): Promise<Booking> {
    const booking = await this.baseQuery(this.dataSource.manager)
      .where('b.id = :bookingId AND b.userId = :userId', { bookingId, userId })
      .getOne();
    if (!booking) throw new NotFoundException('Booking not found');
    return booking;
  }

  // ----------------------------------------------------------------- admin

  async adminList(query: AdminBookingListQueryDto): Promise<AdminBookingDto[]> {
    const qb = this.baseQuery(this.dataSource.manager).innerJoinAndSelect('b.user', 'user');
    if (query.status) qb.andWhere('b.status = :status', { status: query.status });
    if (query.bookingCode) qb.andWhere('b.bookingCode = :code', { code: query.bookingCode.toUpperCase() });
    const bookings = await qb.orderBy('b.startDate', 'ASC').addOrderBy('b.id', 'ASC').take(200).getMany();
    const exts = await this.extensions.forBookings(bookings.map((b) => b.id));
    return bookings.map((b) => toAdminBookingDto(b, exts.get(b.id)));
  }

  async adminDetail(bookingId: number): Promise<AdminBookingDto> {
    const booking = await this.baseQuery(this.dataSource.manager)
      .innerJoinAndSelect('b.user', 'user')
      .where('b.id = :bookingId', { bookingId })
      .getOne();
    if (!booking) throw new NotFoundException('Booking not found');
    const exts = await this.extensions.forBookings([booking.id]);
    return toAdminBookingDto(booking, exts.get(booking.id));
  }

  // --------------------------------------------------------------- helpers

  private baseQuery(m: EntityManager) {
    return m
      .createQueryBuilder(Booking, 'b')
      // A car, driver or customer deleted later must not hide old bookings.
      // Must come before the joins: TypeORM adds `deleted_at IS NULL` to each join when it is created.
      .withDeleted()
      .innerJoinAndSelect('b.car', 'car')
      .leftJoinAndSelect('b.driver', 'driver');
  }

  private period(startDate: string, endDate: string): RentalPeriod {
    const result = validateRentalPeriod(startDate, endDate, new Date());
    if (!result.period) throw new BadRequestException(result.errors);
    return result.period;
  }

  private async isCarFree(carId: number, period: RentalPeriod): Promise<boolean> {
    const taken = await this.dataSource
      .createQueryBuilder(Booking, 'b')
      .where('b.carId = :carId', { carId })
      .andWhere(`b.status IN ('pending_payment', 'confirmed', 'in_progress')`)
      .andWhere(
        `tstzrange(b.start_date, b.end_date, '[)') && tstzrange(CAST(:start AS timestamptz), CAST(:end AS timestamptz), '[)')`,
        { start: period.start.toISOString(), end: period.end.toISOString() },
      )
      .getExists();
    return !taken;
  }
}

export function toBookingDto(b: Booking, extensions: BookingExtension[] = []): BookingDto {
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    status: b.status,
    depositStatus: b.depositStatus,
    depositNote: b.depositNote,
    startDate: b.startDate,
    endDate: b.endDate,
    days: b.days,
    withDriver: b.withDriver,
    car: {
      id: b.car.id,
      brand: b.car.brand,
      model: b.car.model,
      licensePlate: b.car.licensePlate,
      color: b.car.color,
      seats: b.car.seats,
      transmission: b.car.transmission,
      photoUrl: b.car.photoUrl,
    },
    driver: b.driver
      ? { id: b.driver.id, name: b.driver.name, phoneNumber: b.driver.phoneNumber, photoUrl: b.driver.photoUrl }
      : null,
    price: quoteFromAmounts(b),
    paymentExpiresAt: b.paymentExpiresAt,
    pickedUpAt: b.pickedUpAt,
    returnedAt: b.returnedAt,
    extensions: extensions.map(toExtensionDto),
    createdAt: b.createdAt,
  };
}

export function toAdminBookingDto(b: Booking, extensions: BookingExtension[] = []): AdminBookingDto {
  return {
    ...toBookingDto(b, extensions),
    customer: { id: b.user.id, name: b.user.name, email: b.user.email, phoneNumber: b.user.phoneNumber },
  };
}
