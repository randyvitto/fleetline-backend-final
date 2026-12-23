import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { TrackingDto, TrackingListDto } from './dto/tracking.dto';
import { SIMULATED_LABEL, routeFor, simulate } from './route';

@Injectable()
export class TrackingService {
  constructor(private readonly dataSource: DataSource) {}

  async list(now = new Date()): Promise<TrackingListDto> {
    const bookings = await this.query().where(`b.status = 'in_progress'`).orderBy('b.pickedUpAt', 'ASC').getMany();
    return {
      simulated: true,
      label: SIMULATED_LABEL,
      vehicles: bookings.map((b) => this.toDto(b, now)!).filter(Boolean),
    };
  }

  async one(bookingId: number, now = new Date()): Promise<TrackingDto> {
    const booking = await this.query().where('b.id = :bookingId', { bookingId }).getOne();
    if (!booking) throw new NotFoundException('Booking not found');
    const dto = this.toDto(booking, now);
    if (!dto) throw new ConflictException(`${booking.bookingCode} has not been picked up yet: nothing to track`);
    return dto;
  }

  private query() {
    return this.dataSource
      .getRepository(Booking)
      .createQueryBuilder('b')
      // Must come before the joins: TypeORM adds `deleted_at IS NULL` to each join when it is created.
      .withDeleted()
      .innerJoinAndSelect('b.car', 'car')
      .leftJoinAndSelect('b.driver', 'driver');
  }

  private toDto(b: Booking, now: Date): TrackingDto | null {
    const route = routeFor(b.id);
    const sim = simulate(b, now, route);
    if (!sim || !b.pickedUpAt) return null;
    return {
      bookingId: b.id,
      bookingCode: b.bookingCode,
      car: { id: b.car.id, brand: b.car.brand, model: b.car.model, licensePlate: b.car.licensePlate },
      driverName: b.driver?.name ?? null,
      simulated: true,
      label: SIMULATED_LABEL,
      active: sim.active,
      position: sim.position,
      headingDeg: sim.headingDeg,
      progress: sim.progress,
      routeName: route.name,
      route: route.points,
      at: sim.at,
      pickedUpAt: b.pickedUpAt,
      returnedAt: b.returnedAt,
    };
  }
}
