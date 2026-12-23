/**
 * Database enums (must match the migration). `as const` arrays so they can
 * feed TypeORM `enum`, class-validator `@IsIn` and Swagger at the same time.
 */

export const ADMIN_ROLES = ['super_admin', 'operator'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const OAUTH_PROVIDERS = ['google'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export const IDENTITY_DOCUMENT_TYPES = ['ktp', 'passport'] as const;
export type IdentityDocumentType = (typeof IDENTITY_DOCUMENT_TYPES)[number];

export const CAR_SIZES = ['compact', 'sedan', 'suv', 'mpv', 'van'] as const;
export type CarSize = (typeof CAR_SIZES)[number];

export const FUEL_TYPES = ['petrol', 'diesel', 'electric', 'hybrid'] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const TRANSMISSIONS = ['manual', 'automatic'] as const;
export type Transmission = (typeof TRANSMISSIONS)[number];

export const DRIVER_STATUSES = ['available', 'on_trip', 'off_duty'] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const BOOKING_STATUSES = [
  'pending_payment',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'expired',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/** Statuses covered by the anti double-booking exclusion constraints. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingStatus[] = ['pending_payment', 'confirmed', 'in_progress'];

export const DEPOSIT_STATUSES = ['unpaid', 'held', 'refunded', 'withheld'] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const BOOKING_EXTENSION_STATUSES = ['pending_payment', 'paid', 'expired'] as const;
export type BookingExtensionStatus = (typeof BOOKING_EXTENSION_STATUSES)[number];

export const INSPECTION_TYPES = ['pickup', 'return'] as const;
export type InspectionType = (typeof INSPECTION_TYPES)[number];

/** Side-neutral names on purpose (driver side differs per country). */
export const CAR_ZONES = [
  'front_bumper',
  'rear_bumper',
  'hood',
  'trunk',
  'roof',
  'windshield',
  'driver_door',
  'passenger_door',
  'rear_driver_door',
  'rear_passenger_door',
  'driver_mirror',
  'passenger_mirror',
  'interior',
] as const;
export type CarZone = (typeof CAR_ZONES)[number];

export const DAMAGE_TYPES = ['scratch', 'dent', 'crack', 'stain', 'other'] as const;
export type DamageType = (typeof DAMAGE_TYPES)[number];

export const NOTIFICATION_TYPES = [
  'payment_reminder',
  'return_reminder',
  'payment_expired',
  'booking_confirmed',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
