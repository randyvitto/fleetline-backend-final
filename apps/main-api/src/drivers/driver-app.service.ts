import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { localDate } from '../bookings/pricing/rental-period';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { Inspection } from '../inspections/entities/inspection.entity';
import { AdminDriversService } from './admin-drivers.service';
import { driverStatusChange } from './driver-status';
import {
  DRIVER_VISIBLE_STATUSES,
  DriverBookingDetailDto,
  DriverBookingSummaryDto,
  DriverScheduleDto,
  DriverScheduleQueryDto,
  DriverVisibleStatus,
  UpdateMyDriverStatusDto,
} from './dto/driver-app.dto';
import { DriverDto } from './dto/driver.dto';
import { Driver } from './entities/driver.entity';
import { scheduleRange } from './schedule-range';

/**
 * What a logged-in driver can do: see their profile, toggle availability,
 * and read the bookings assigned to them (no prices, no documents).
 */
@Injectable()
export class DriverAppService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly drivers: AdminDriversService,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  me(driverId: number): Promise<DriverDto> {
    return this.drivers.detail(driverId);
  }

  async setStatus(driverId: number, dto: UpdateMyDriverStatusDto): Promise<DriverDto> {
    const driver = await this.drivers.find(driverId);
    const change = driverStatusChange(driver.status, dto.status);
    if (!change.ok) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        reason: change.reason,
        message: 'You are on a trip. Your status changes back to available when the car is returned.',
      });
    }
    if (change.changed) await this.dataSource.getRepository(Driver).update({ id: driverId }, { status: change.status });
    return this.drivers.detail(driverId);
  }

  async schedule(driverId: number, query: DriverScheduleQueryDto): Promise<DriverScheduleDto> {
    const tz = this.config.timezone;
    const range = scheduleRange(query.date ?? localDate(new Date(), tz), query.view ?? 'week', tz);
    const bookings = await this.dataSource
      .getRepository(Booking)
      .createQueryBuilder('b')
      // A customer or car deleted later must not hide past trips.
      // Must come before the joins: TypeORM adds `deleted_at IS NULL` to each join when it is created.
      .withDeleted()
      .innerJoinAndSelect('b.car', 'car')
      .innerJoinAndSelect('b.user', 'user')
      .where('b.driverId = :driverId', { driverId })
      .andWhere('b.status IN (:...statuses)', { statuses: DRIVER_VISIBLE_STATUSES })
      .andWhere(
        `tstzrange(b.start_date, b.end_date, '[)') && tstzrange(CAST(:from AS timestamptz), CAST(:to AS timestamptz), '[)')`,
        { from: range.from.toISOString(), to: range.to.toISOString() },
      )
      .orderBy('b.startDate', 'ASC')
      .getMany();
    return { ...range, bookings: bookings.map(toSummary) };
  }

  async booking(driverId: number, bookingId: number): Promise<DriverBookingDetailDto> {
    const b = await this.dataSource.getRepository(Booking).findOne({
      where: { id: bookingId, driverId, status: In([...DRIVER_VISIBLE_STATUSES]) },
      relations: { car: true, user: true },
      withDeleted: true,
    });
    // Same 404 for "does not exist" and "not yours": do not reveal other bookings.
    if (!b) throw new NotFoundException('Booking not found');
    const inspections = await this.dataSource.getRepository(Inspection).find({ where: { bookingId: b.id } });
    const completedAt = (type: 'pickup' | 'return') => inspections.find((i) => i.type === type)?.completedAt ?? null;
    return {
      ...toSummary(b),
      withDriver: b.withDriver,
      customer: { name: b.user.name, phoneNumber: b.user.phoneNumber },
      pickedUpAt: b.pickedUpAt,
      returnedAt: b.returnedAt,
      pickupInspectionCompletedAt: completedAt('pickup'),
      returnInspectionCompletedAt: completedAt('return'),
    };
  }
}

function toSummary(b: Booking): DriverBookingSummaryDto {
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    status: b.status as DriverVisibleStatus,
    startDate: b.startDate,
    endDate: b.endDate,
    days: b.days,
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
    customerName: b.user.name,
  };
}
