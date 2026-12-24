import { dbConnectionEnv, SnakeNamingStrategy } from '@app/shared';
import { DataSourceOptions } from 'typeorm';
import { Admin } from '../admins/entities/admin.entity';
import { AdminLoginChallenge } from '../auth/entities/admin-login-challenge.entity';
import { OAuthAccount } from '../auth/entities/oauth-account.entity';
import { PasswordResetToken } from '../auth/entities/password-reset-token.entity';
import { BookingExtension } from '../bookings/entities/booking-extension.entity';
import { Booking } from '../bookings/entities/booking.entity';
import { Car } from '../cars/entities/car.entity';
import { mainConfig } from '../config/app.config';
import { DrivingLicense } from '../documents/entities/driving-license.entity';
import { IdentityDocument } from '../documents/entities/identity-document.entity';
import { Driver } from '../drivers/entities/driver.entity';
import { InspectionMark } from '../inspections/entities/inspection-mark.entity';
import { Inspection } from '../inspections/entities/inspection.entity';
import { Notification } from '../notifications/entities/notification.entity';
import { User } from '../users/entities/user.entity';
import { InitSchema1764806400000 } from './migrations/1764806400000-InitSchema';
import { DriverLogin1765200000000 } from './migrations/1765200000000-DriverLogin';
import { CarPlatePartialUnique1765300000000 } from './migrations/1765300000000-CarPlatePartialUnique';
import { PasswordReset1765400000000 } from './migrations/1765400000000-PasswordReset';
import { ResetCodeAttempts1765500000000 } from './migrations/1765500000000-ResetCodeAttempts';
import { AdminMfa1765600000000 } from './migrations/1765600000000-AdminMfa';

/** Registered explicitly (no globs): the app is bundled by webpack. */
export const ENTITIES = [
  User,
  Admin,
  OAuthAccount,
  PasswordResetToken,
  AdminLoginChallenge,
  Driver,
  DrivingLicense,
  IdentityDocument,
  Car,
  Booking,
  BookingExtension,
  Inspection,
  InspectionMark,
  Notification,
];
export const MIGRATIONS = [
  InitSchema1764806400000,
  DriverLogin1765200000000,
  CarPlatePartialUnique1765300000000,
  PasswordReset1765400000000,
  ResetCodeAttempts1765500000000,
  AdminMfa1765600000000,
];

export function databaseOptions(): DataSourceOptions {
  return {
    type: 'postgres',
    ...dbConnectionEnv(),
    database: mainConfig().dbName,
    entities: ENTITIES,
    migrations: MIGRATIONS,
    migrationsRun: true,
    synchronize: false,
    namingStrategy: new SnakeNamingStrategy(),
  };
}
