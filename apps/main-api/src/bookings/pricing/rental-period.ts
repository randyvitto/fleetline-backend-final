/** Pure rental period rules: dates first, everything else depends on them. */

const DAY_MS = 24 * 3600_000;
export const MAX_RENTAL_DAYS = 30;
/** A start picked "now" in a date picker must not fail because the request took a second. */
export const START_GRACE_MS = 5 * 60_000;

export interface RentalPeriod {
  start: Date;
  end: Date;
  days: number;
}

/** days = max(1, ceil((end - start) / 24 h)). */
export function rentalDays(start: Date, end: Date): number {
  return Math.max(1, Math.ceil((end.getTime() - start.getTime()) / DAY_MS));
}

/** Returns the period or a list of human-readable problems. */
export function validateRentalPeriod(
  startIso: string,
  endIso: string,
  now: Date,
): { period: RentalPeriod; errors: [] } | { period: null; errors: string[] } {
  const start = new Date(startIso);
  const end = new Date(endIso);
  const errors: string[] = [];
  if (Number.isNaN(start.getTime())) errors.push('startDate is not a valid date');
  if (Number.isNaN(end.getTime())) errors.push('endDate is not a valid date');
  if (errors.length) return { period: null, errors };

  if (end.getTime() <= start.getTime()) errors.push('endDate must be after startDate');
  if (start.getTime() < now.getTime() - START_GRACE_MS) errors.push('startDate must not be in the past');
  const days = rentalDays(start, end);
  if (days > MAX_RENTAL_DAYS) errors.push(`A rental can last at most ${MAX_RENTAL_DAYS} days`);
  if (errors.length) return { period: null, errors };
  return { period: { start, end, days }, errors: [] };
}

/** Calendar date 'YYYY-MM-DD' of an instant in the given IANA timezone. */
export function localDate(instant: Date, timeZone: string): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    instant,
  );
}
