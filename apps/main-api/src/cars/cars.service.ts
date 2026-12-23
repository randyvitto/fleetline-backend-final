import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Booking } from '../bookings/entities/booking.entity';
import { computeQuote } from '../bookings/pricing/quote';
import { RentalPeriod, validateRentalPeriod } from '../bookings/pricing/rental-period';
import { isUniqueViolation } from '../common/db-errors';
import { ACTIVE_BOOKING_STATUSES } from '../common/enums';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { DriversService } from '../drivers/drivers.service';
import { StorageService } from '../storage/storage.service';
import { CarDetailQueryDto, CarSearchQueryDto } from './dto/car-query.dto';
import { CarDetailDto, CarDto, CarSearchResponseDto } from './dto/car.dto';
import { CreateCarDto, UpdateCarDto } from './dto/save-car.dto';
import { Car } from './entities/car.entity';

/** Cars overlapping [start, end) with an active booking are taken. Parameterised; casts via CAST(). */
const NO_OVERLAPPING_BOOKING = `NOT EXISTS (
  SELECT 1 FROM bookings b
   WHERE b.car_id = c.id
     AND b.status IN (:...activeStatuses)
     AND tstzrange(b.start_date, b.end_date, '[)')
         && tstzrange(CAST(:start AS timestamptz), CAST(:end AS timestamptz), '[)'))`;

@Injectable()
export class CarsService {
  constructor(
    @InjectRepository(Car) private readonly cars: Repository<Car>,
    private readonly drivers: DriversService,
    private readonly storage: StorageService,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  // ------------------------------------------------------------ public

  /**
   * Cars matching the filters for a period, cheapest first, each with a quote.
   * onlyAvailable=true (GET /cars/available) drops taken cars; otherwise
   * (GET /cars) they stay in the list with available=false.
   */
  async search(q: CarSearchQueryDto, onlyAvailable: boolean): Promise<CarSearchResponseDto> {
    const period = this.period(q.startDate, q.endDate);
    const withDriver = q.withDriver ?? false;
    const driverAvailable = withDriver
      ? (await this.drivers.findAvailableDriver(period.start, period.end)) !== null
      : null;

    let rows: { car: Car; free: boolean }[] = [];
    if (!(onlyAvailable && driverAvailable === false)) {
      const qb = this.cars
        .createQueryBuilder('c')
        .addSelect(NO_OVERLAPPING_BOOKING, 'car_free')
        .setParameters({
          activeStatuses: ACTIVE_BOOKING_STATUSES,
          start: period.start.toISOString(),
          end: period.end.toISOString(),
        })
        .where('c.isActive = true');
      if (onlyAvailable) qb.andWhere(NO_OVERLAPPING_BOOKING);
      if (q.seats !== undefined) qb.andWhere('c.seats >= :seats', { seats: q.seats });
      if (q.transmission) qb.andWhere('c.transmission = :transmission', { transmission: q.transmission });
      if (q.size) qb.andWhere('c.size = :size', { size: q.size });
      if (q.fuelType) qb.andWhere('c.fuel_type = :fuelType', { fuelType: q.fuelType });
      if (q.maxBudget !== undefined) {
        // The car's rental for the whole period only: no driver fee, no deposit.
        qb.andWhere('c.daily_price * :days <= :maxBudget', { days: period.days, maxBudget: q.maxBudget });
      }
      const { entities, raw } = await qb.orderBy('c.dailyPrice', 'ASC').addOrderBy('c.id', 'ASC').getRawAndEntities();
      rows = entities.map((car, i) => ({ car, free: raw[i].car_free === true }));
    }

    return {
      startDate: period.start,
      endDate: period.end,
      days: period.days,
      withDriver,
      driverAvailable,
      count: rows.length,
      cars: rows.map(({ car, free }) => ({
        ...toCarDto(car),
        available: free && driverAvailable !== false,
        quote: computeQuote(car, period.days, withDriver, this.config.driverDailyFee),
      })),
    };
  }

  async detail(id: number, q: CarDetailQueryDto): Promise<CarDetailDto> {
    const car = await this.cars.findOne({ where: { id, isActive: true } });
    if (!car) throw new NotFoundException('Car not found');
    if (!q.startDate && !q.endDate) return toCarDto(car);
    if (!q.startDate || !q.endDate) throw new BadRequestException('Give both startDate and endDate, or neither');

    const period = this.period(q.startDate, q.endDate);
    const withDriver = q.withDriver ?? false;
    const carFree = await this.isCarFree(car.id, period);
    const driverAvailable = withDriver
      ? (await this.drivers.findAvailableDriver(period.start, period.end)) !== null
      : null;
    return {
      ...toCarDto(car),
      availability: {
        startDate: period.start,
        endDate: period.end,
        available: carFree && driverAvailable !== false,
        driverAvailable,
        quote: computeQuote(car, period.days, withDriver, this.config.driverDailyFee),
      },
    };
  }

  // ------------------------------------------------------------- admin

  async adminList(): Promise<CarDto[]> {
    const cars = await this.cars.find({ order: { isActive: 'DESC', dailyPrice: 'ASC', id: 'ASC' } });
    return cars.map(toCarDto);
  }

  async create(dto: CreateCarDto, photo: Express.Multer.File | undefined): Promise<CarDto> {
    await this.assertPlateFree(dto.licensePlate);
    const photoUrl = photo ? (await this.storage.upload(photo, 'cars')).url : null;
    const { photo: _ignored, ...fields } = dto;
    return toCarDto(await this.savePlateSafe(this.cars.create({ ...fields, photoUrl, isActive: true })));
  }

  async update(id: number, dto: UpdateCarDto, photo: Express.Multer.File | undefined): Promise<CarDto> {
    const car = await this.cars.findOne({ where: { id } });
    if (!car) throw new NotFoundException('Car not found');
    if (dto.licensePlate && dto.licensePlate !== car.licensePlate) await this.assertPlateFree(dto.licensePlate, id);
    const { photo: _ignored, ...fields } = dto;
    // @Transform decorators materialise omitted fields as undefined: only apply what was sent.
    Object.assign(car, Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)));
    if (photo) car.photoUrl = (await this.storage.upload(photo, 'cars')).url;
    return toCarDto(await this.savePlateSafe(car));
  }

  /**
   * Soft delete: past bookings keep showing the car, the plate becomes free
   * again. Refused while the car has a pending, confirmed or ongoing booking.
   */
  async remove(id: number): Promise<void> {
    await this.cars.manager.transaction(async (m) => {
      const car = await m.findOne(Car, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!car) throw new NotFoundException('Car not found');
      const active = await m.count(Booking, { where: { carId: id, status: In([...ACTIVE_BOOKING_STATUSES]) } });
      if (active > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          reason: 'car_has_active_bookings',
          message: `This car has ${active} active booking(s). Let them finish or cancel them first, or hide the car (isActive=false) instead.`,
          activeBookings: active,
        });
      }
      await m.update(Car, { id }, { isActive: false });
      await m.softDelete(Car, { id });
    });
  }

  // ----------------------------------------------------------- helpers

  private period(startDate: string, endDate: string): RentalPeriod {
    const result = validateRentalPeriod(startDate, endDate, new Date());
    if (!result.period) throw new BadRequestException(result.errors);
    return result.period;
  }

  private async isCarFree(carId: number, period: RentalPeriod): Promise<boolean> {
    const count = await this.cars
      .createQueryBuilder('c')
      .where('c.id = :carId', { carId })
      .andWhere(NO_OVERLAPPING_BOOKING, {
        activeStatuses: ACTIVE_BOOKING_STATUSES,
        start: period.start.toISOString(),
        end: period.end.toISOString(),
      })
      .getCount();
    return count === 1;
  }

  private async assertPlateFree(licensePlate: string, exceptId?: number): Promise<void> {
    // Deleted cars do not reserve their plate (partial unique index).
    const other = await this.cars.findOne({ where: { licensePlate } });
    if (other && other.id !== exceptId) throw new ConflictException(`License plate ${licensePlate} already exists`);
  }

  private async savePlateSafe(car: Car): Promise<Car> {
    try {
      return await this.cars.save(car);
    } catch (err) {
      if (isUniqueViolation(err, 'cars_license_plate_key')) {
        throw new ConflictException(`License plate ${car.licensePlate} already exists`);
      }
      throw err;
    }
  }
}

export function toCarDto(c: Car): CarDto {
  return {
    id: c.id,
    brand: c.brand,
    model: c.model,
    year: c.year,
    licensePlate: c.licensePlate,
    color: c.color,
    size: c.size,
    fuelType: c.fuelType,
    transmission: c.transmission,
    seats: c.seats,
    dailyPrice: c.dailyPrice,
    depositAmount: c.depositAmount,
    photoUrl: c.photoUrl,
    isActive: c.isActive,
  };
}
