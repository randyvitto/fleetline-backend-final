import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { hashPassword } from '../auth/password';
import { Booking } from '../bookings/entities/booking.entity';
import { isUniqueViolation } from '../common/db-errors';
import { ACTIVE_BOOKING_STATUSES } from '../common/enums';
import { DrivingLicense } from '../documents/entities/driving-license.entity';
import { toLicenseDto } from '../documents/documents.service';
import { StorageService } from '../storage/storage.service';
import { CreateDriverDto, DriverDto, UpdateDriverDto } from './dto/driver.dto';
import { Driver } from './entities/driver.entity';

@Injectable()
export class AdminDriversService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
  ) {}

  async list(): Promise<DriverDto[]> {
    const drivers = await this.dataSource.getRepository(Driver).find({ order: { id: 'ASC' } });
    return this.withLicenses(drivers);
  }

  async detail(id: number): Promise<DriverDto> {
    return (await this.withLicenses([await this.find(id)]))[0];
  }

  async create(dto: CreateDriverDto, photo: Express.Multer.File | undefined): Promise<DriverDto> {
    const photoUrl = photo ? (await this.storage.upload(photo, 'drivers')).url : null;
    const repo = this.dataSource.getRepository(Driver);
    const driver = await this.saveUnique(() =>
      hashPassword(dto.password).then((password) =>
        repo.save(repo.create({ name: dto.name, phoneNumber: dto.phoneNumber, username: dto.username, password, photoUrl })),
      ),
    );
    return this.detail(driver.id);
  }

  async update(id: number, dto: UpdateDriverDto): Promise<DriverDto> {
    const driver = await this.find(id);
    // @Transform materialises omitted fields as undefined: keep only the ones sent.
    const { password, ...rest } = dto;
    const changes: Partial<Driver> = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
    if (password !== undefined) changes.password = await hashPassword(password);
    await this.saveUnique(() => this.dataSource.getRepository(Driver).save(Object.assign(driver, changes)));
    return this.detail(id);
  }

  /** Maps the case-insensitive unique index on username to 409. */
  private async saveUnique<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err) {
      if (isUniqueViolation(err, 'drivers_username_key')) throw new ConflictException('Username already taken');
      throw err;
    }
  }

  /**
   * Soft delete: past bookings keep showing the driver, the username becomes
   * free, the driver can no longer log in. Their licences are removed for good
   * (licence numbers are unique). Refused while the driver has an active booking.
   */
  async remove(id: number): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const driver = await m.findOne(Driver, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!driver) throw new NotFoundException('Driver not found');
      const active = await m.count(Booking, { where: { driverId: id, status: In([...ACTIVE_BOOKING_STATUSES]) } });
      if (active > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          reason: 'driver_has_active_bookings',
          message: `This driver has ${active} active booking(s). Let them finish or reassign them first, or retire the driver (isActive=false) instead.`,
          activeBookings: active,
        });
      }
      await m.delete(DrivingLicense, { driverId: id });
      await m.update(Driver, { id }, { isActive: false, status: 'off_duty' });
      await m.softDelete(Driver, { id });
    });
  }

  async find(id: number): Promise<Driver> {
    const driver = await this.dataSource.getRepository(Driver).findOneBy({ id });
    if (!driver) throw new NotFoundException('Driver not found');
    return driver;
  }

  private async withLicenses(drivers: Driver[]): Promise<DriverDto[]> {
    const licenses = drivers.length
      ? await this.dataSource
          .getRepository(DrivingLicense)
          .findBy({ driverId: In(drivers.map((d) => d.id)), isActive: true })
      : [];
    return drivers.map((d) => {
      const license = licenses.find((l) => l.driverId === d.id);
      return {
        id: d.id,
        name: d.name,
        username: d.username,
        phoneNumber: d.phoneNumber,
        photoUrl: d.photoUrl,
        status: d.status,
        isActive: d.isActive,
        drivingLicense: license ? toLicenseDto(license) : null,
        createdAt: d.createdAt,
      };
    });
  }
}
