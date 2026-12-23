/** Date helpers for demo data. Asia/Jakarta is UTC+7 all year (no DST). */

const JAKARTA_OFFSET_MS = 7 * 3600_000;
const HOUR = 3600_000;
const DAY = 24 * HOUR;

/**
 * The next Saturday 09:00 WIB strictly after today's date in Jakarta, ending
 * Monday 09:00 WIB (2 rental days). Run on a Friday -> tomorrow.
 */
export function nextWeekendJakarta(now: Date): { start: Date; end: Date } {
  const local = new Date(now.getTime() + JAKARTA_OFFSET_MS); // UTC fields = Jakarta wall clock
  const dayOfWeek = local.getUTCDay(); // 0 = Sunday, 6 = Saturday
  const daysUntilSaturday = (6 - dayOfWeek + 7) % 7 || 7;
  const startWallClock = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() + daysUntilSaturday,
    9,
  );
  const start = new Date(startWallClock - JAKARTA_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 2 * DAY) };
}

/** A rental that is underway right now: started 24 h ago, due back in 24 h (on the hour). */
export function ongoingRental(now: Date): { start: Date; end: Date } {
  const hour = Math.floor(now.getTime() / HOUR) * HOUR;
  return { start: new Date(hour - DAY), end: new Date(hour + DAY) };
}

/** Tomorrow (Jakarta date) 09:00 WIB to 2 days later: an upcoming trip for the driver schedule. */
export function tomorrowMorningJakarta(now: Date): { start: Date; end: Date } {
  const local = new Date(now.getTime() + JAKARTA_OFFSET_MS);
  const startWallClock = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1, 9);
  const start = new Date(startWallClock - JAKARTA_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 2 * DAY) };
}

/** Calendar date ('YYYY-MM-DD') in Jakarta, shifted by whole years. */
export function jakartaDate(now: Date, addYears = 0): string {
  const local = new Date(now.getTime() + JAKARTA_OFFSET_MS);
  local.setUTCFullYear(local.getUTCFullYear() + addYears);
  return local.toISOString().slice(0, 10);
}
