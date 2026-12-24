import { Logger } from '@nestjs/common';
import { hash } from 'bcryptjs';
import { DataSource, EntityManager, In } from 'typeorm';
import { Admin } from '../../admins/entities/admin.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Car } from '../../cars/entities/car.entity';
import { DrivingLicense } from '../../documents/entities/driving-license.entity';
import { IdentityDocument } from '../../documents/entities/identity-document.entity';
import { Driver } from '../../drivers/entities/driver.entity';
import { InspectionMark } from '../../inspections/entities/inspection-mark.entity';
import { Inspection } from '../../inspections/entities/inspection.entity';
import { mainConfig } from '../../config/app.config';
import { User } from '../../users/entities/user.entity';
import {
  carPhoto,
  DEMO_ADMIN,
  DEMO_BOOKING_CODES,
  DEMO_USER,
  docPhoto,
  SEED_CARS,
  SEED_DRIVER_PASSWORD,
  SEED_DRIVERS,
  WALK_IN_USER,
} from './seed-data';
import { jakartaDate, nextWeekendJakarta, ongoingRental, tomorrowMorningJakarta } from './seed-dates';

const DAY_MS = 24 * 3600_000;

/**
 * Idempotent demo seed. Master data is upserted by natural keys (and restored
 * if soft-deleted); the two demo bookings are deleted and recreated, which
 * resets the booth flow. Safe to run any number of times.
 */
export async function runSeed(dataSource: DataSource, logger = new Logger('Seed')): Promise<void> {
  const now = new Date();

  const { admin, demoUser, walkIn, cars, drivers } = await dataSource.transaction(async (m) => {
    const admin = await upsertAdmin(m);
    const demoUser = await upsertUser(m, DEMO_USER.email, {
      name: DEMO_USER.name,
      phoneNumber: DEMO_USER.phoneNumber,
      password: await hash(DEMO_USER.password, 10),
    });
    const walkIn = await upsertUser(m, WALK_IN_USER.email, {
      name: WALK_IN_USER.name,
      phoneNumber: WALK_IN_USER.phoneNumber,
      password: null,
    });
    await upsertDemoPaperwork(m, demoUser, now);
    const cars = await upsertCars(m);
    const drivers = await upsertDrivers(m, now);
    return { admin, demoUser, walkIn, cars, drivers };
  });
  logger.log(`Master data: admin "${admin.username}", 2 users, ${cars.size} cars, ${SEED_DRIVERS.length} drivers`);

  await dataSource.getRepository(Booking).delete({ bookingCode: In(Object.values(DEMO_BOOKING_CODES)) });

  // 1) A 7-seater already taken next weekend: booking it again must be rejected (409).
  const weekend = nextWeekendJakarta(now);
  await createDemoBooking(dataSource, logger, 'weekend 7-seater', async (m) => {
    await insertBooking(m, {
      bookingCode: DEMO_BOOKING_CODES.weekend,
      user: walkIn,
      car: cars.get('avanza')!,
      ...weekend,
      status: 'confirmed',
      depositStatus: 'held',
    });
  });

  // 2) A rental underway, with a pickup record that photographed a scratch: ready for the return flow.
  const ongoing = ongoingRental(now);
  await createDemoBooking(dataSource, logger, 'return flow', async (m) => {
    const booking = await insertBooking(m, {
      bookingCode: DEMO_BOOKING_CODES.returnFlow,
      user: demoUser,
      car: cars.get('brio')!,
      ...ongoing,
      status: 'in_progress',
      depositStatus: 'held',
      pickedUpAt: ongoing.start,
    });
    const pickup = await m.save(
      m.create(Inspection, {
        bookingId: booking.id,
        type: 'pickup',
        performedByAdminId: admin.id,
        notes: 'Fuel full. Odometer 23,456 km. (demo data)',
        completedAt: ongoing.start,
        createdAt: ongoing.start,
      }),
    );
    await m.save(
      InspectionMark,
      [
        { zone: 'driver_door', hasDamage: true, damageType: 'scratch', note: 'Light scratch, about 5 cm, below the handle' },
        { zone: 'front_bumper', hasDamage: false, damageType: null, note: null },
        { zone: 'rear_bumper', hasDamage: false, damageType: null, note: null },
      ].map((mark) =>
        m.create(InspectionMark, {
          ...mark,
          inspectionId: pickup.id,
          photoUrl: docPhoto(`PICKUP ${mark.zone}${mark.hasDamage ? ' scratch' : ''}`),
          createdAt: ongoing.start, // the dated proof: taken at pickup
        } as Partial<InspectionMark>),
      ),
    );
  });

  // 3) An upcoming paid trip with a driver, so the driver app schedule is not empty.
  const upcoming = tomorrowMorningJakarta(now);
  await createDemoBooking(dataSource, logger, 'with driver (driver schedule)', async (m) => {
    await insertBooking(m, {
      bookingCode: DEMO_BOOKING_CODES.withDriver,
      user: demoUser,
      car: cars.get('vios')!,
      ...upcoming,
      status: 'confirmed',
      depositStatus: 'held',
      driver: drivers.get('agus')!,
    });
  });

  logger.log(`Demo login: ${DEMO_USER.email} / ${DEMO_USER.password}; admin: ${DEMO_ADMIN.username} / ${DEMO_ADMIN.password}`);
  logger.log(`Driver app: ${SEED_DRIVERS.map((d) => d.username).join(', ')} / ${SEED_DRIVER_PASSWORD}`);
  logger.log(
    `Weekend already booked: ${cars.get('avanza')!.brand} ${cars.get('avanza')!.model} ` +
      `${weekend.start.toISOString()} -> ${weekend.end.toISOString()}`,
  );
}

// ------------------------------------------------------------ master data

async function upsertAdmin(m: EntityManager): Promise<Admin> {
  const existing = await m.findOne(Admin, { where: { username: DEMO_ADMIN.username }, withDeleted: true });
  return m.save(
    m.create(Admin, {
      ...existing,
      username: DEMO_ADMIN.username,
      name: DEMO_ADMIN.name,
      email: DEMO_ADMIN.email,
      role: DEMO_ADMIN.role,
      password: await hash(DEMO_ADMIN.password, 10),
      isActive: true,
      deletedAt: null,
    }),
  );
}

async function upsertUser(
  m: EntityManager,
  email: string,
  values: Pick<User, 'name' | 'phoneNumber' | 'password'>,
): Promise<User> {
  const existing = await m.findOne(User, { where: { email }, withDeleted: true });
  return m.save(m.create(User, { ...existing, ...values, email, isActive: true, deletedAt: null }));
}

async function upsertDemoPaperwork(m: EntityManager, user: User, now: Date): Promise<void> {
  const ktp = await m.findOne(IdentityDocument, {
    where: { type: 'ktp', number: DEMO_USER.ktpNumber },
    withDeleted: true,
  });
  await m.save(
    m.create(IdentityDocument, {
      ...ktp,
      userId: user.id,
      type: 'ktp',
      number: DEMO_USER.ktpNumber,
      issuingCountry: 'ID',
      photoUrl: docPhoto('KTP'),
      expiryDate: null,
      isActive: true,
      deletedAt: null,
    }),
  );
  await upsertLicense(m, { userId: user.id, driverId: null }, DEMO_USER.simNumber, 'SIM A (demo customer)', now);
}

async function upsertLicense(
  m: EntityManager,
  owner: { userId: number | null; driverId: number | null },
  number: string,
  label: string,
  now: Date,
): Promise<void> {
  const existing = await m.findOne(DrivingLicense, {
    where: { issuingCountry: 'ID', number },
    withDeleted: true,
  });
  await m.save(
    m.create(DrivingLicense, {
      ...existing,
      ...owner,
      number,
      issuingCountry: 'ID',
      photoUrl: docPhoto(label),
      issueDate: jakartaDate(now, -2),
      expiryDate: jakartaDate(now, 3),
      isActive: true,
      deletedAt: null,
    }),
  );
}

async function upsertCars(m: EntityManager): Promise<Map<string, Car>> {
  const cars = new Map<string, Car>();
  for (const { key, ...data } of SEED_CARS) {
    // A live car with this plate wins over a soft-deleted one (the plate is unique among live cars only).
    const existing =
      (await m.findOne(Car, { where: { licensePlate: data.licensePlate } })) ??
      (await m.findOne(Car, { where: { licensePlate: data.licensePlate }, withDeleted: true }));
    const car = await m.save(
      m.create(Car, {
        ...existing,
        ...data,
        photoUrl: carPhoto(`${data.brand} ${data.model}`),
        isActive: true,
        deletedAt: null,
      }),
    );
    cars.set(key, car);
  }
  return cars;
}

async function upsertDrivers(m: EntityManager, now: Date): Promise<Map<string, Driver>> {
  const drivers = new Map<string, Driver>();
  const password = await hash(SEED_DRIVER_PASSWORD, 10);
  for (const d of SEED_DRIVERS) {
    // Live rows first (username is unique among live drivers), then a soft-deleted one to restore.
    const existing =
      (await m.findOne(Driver, { where: { username: d.username } })) ??
      (await m.findOne(Driver, { where: { phoneNumber: d.phoneNumber } })) ??
      (await m.findOne(Driver, { where: { phoneNumber: d.phoneNumber }, withDeleted: true }));
    const driver = await m.save(
      m.create(Driver, {
        ...existing,
        name: d.name,
        username: d.username,
        password,
        phoneNumber: d.phoneNumber,
        photoUrl: docPhoto(`DRIVER ${d.name}`),
        status: 'available',
        isActive: true,
        deletedAt: null,
      }),
    );
    await upsertLicense(m, { userId: null, driverId: driver.id }, d.licenseNumber, `SIM A ${d.name}`, now);
    drivers.set(d.username, driver);
  }
  return drivers;
}

// --------------------------------------------------------------- bookings

interface DemoBookingInput {
  bookingCode: string;
  user: User;
  car: Car;
  start: Date;
  end: Date;
  status: Booking['status'];
  depositStatus: Booking['depositStatus'];
  pickedUpAt?: Date;
  /** Set for a with-driver booking (adds the driver fee like the real quote). */
  driver?: Driver;
}

/** Booking with the quote snapshot computed like the real flow. */
async function insertBooking(m: EntityManager, b: DemoBookingInput): Promise<Booking> {
  const days = Math.max(1, Math.ceil((b.end.getTime() - b.start.getTime()) / DAY_MS));
  return m.save(
    m.create(Booking, {
      bookingCode: b.bookingCode,
      userId: b.user.id,
      carId: b.car.id,
      driverId: b.driver?.id ?? null,
      startDate: b.start,
      endDate: b.end,
      withDriver: !!b.driver,
      days,
      dailyPrice: b.car.dailyPrice,
      rentalAmount: b.car.dailyPrice * days,
      driverFee: b.driver ? mainConfig().driverDailyFee * days : 0,
      depositAmount: b.car.depositAmount,
      status: b.status,
      depositStatus: b.depositStatus,
      pickedUpAt: b.pickedUpAt ?? null,
    }),
  );
}

/**
 * Each demo booking gets its own transaction: if a rehearsal booking now
 * occupies the same car and dates (exclusion constraint, 23P01), skip it
 * with a warning instead of failing the whole seed.
 */
async function createDemoBooking(
  dataSource: DataSource,
  logger: Logger,
  label: string,
  work: (m: EntityManager) => Promise<void>,
): Promise<void> {
  try {
    await dataSource.transaction(work);
    logger.log(`Demo booking created: ${label}`);
  } catch (err) {
    if (err?.code === '23P01') {
      logger.warn(`Skipped demo booking "${label}": the car is already booked for those dates (${err.constraint})`);
      return;
    }
    throw err;
  }
}
