import { DriverStatus } from '../common/enums';

/** What a driver may set themselves. on_trip is owned by pickup / return. */
export const SELF_SERVICE_DRIVER_STATUSES = ['available', 'off_duty'] as const;
export type SelfServiceDriverStatus = (typeof SELF_SERVICE_DRIVER_STATUSES)[number];

export type DriverStatusChange =
  | { ok: true; status: SelfServiceDriverStatus; changed: boolean }
  | { ok: false; reason: 'driver_on_trip' };

/**
 * A driver toggles between available and off_duty. While on_trip the status
 * belongs to the handover flow (pickup sets it, return clears it).
 */
export function driverStatusChange(current: DriverStatus, requested: SelfServiceDriverStatus): DriverStatusChange {
  if (current === 'on_trip') return { ok: false, reason: 'driver_on_trip' };
  return { ok: true, status: requested, changed: current !== requested };
}
