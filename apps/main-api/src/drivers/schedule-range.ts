export const SCHEDULE_VIEWS = ['day', 'week'] as const;
export type ScheduleView = (typeof SCHEDULE_VIEWS)[number];

export interface ScheduleRange {
  view: ScheduleView;
  /** The requested calendar date, 'YYYY-MM-DD'. */
  date: string;
  /** Local midnight at the start of the range (inclusive). */
  from: Date;
  /** Local midnight at the end of the range (exclusive). */
  to: Date;
  /** Every calendar day in the range, 'YYYY-MM-DD' (1 for day, 7 for week starting Monday). */
  days: string[];
}

/** Offset of `timeZone` from UTC at `instant`, in ms (Jakarta: +7 h). */
function offsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant of 00:00 local time on calendar day `ymd` in `timeZone`. */
export function localMidnight(ymd: string, timeZone: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  const wallClock = Date.UTC(y, m - 1, d);
  // Offset measured near the target instant (exact for zones without DST such as Asia/Jakarta).
  return new Date(wallClock - offsetMs(new Date(wallClock), timeZone));
}

/** 'YYYY-MM-DD' shifted by whole days (calendar arithmetic, no timezone involved). */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Range shown by the driver schedule. `day`: that calendar day. `week`:
 * Monday to Sunday containing `date`. Both in the app timezone.
 */
export function scheduleRange(date: string, view: ScheduleView, timeZone: string): ScheduleRange {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const first = view === 'week' ? addDays(date, -((weekday + 6) % 7)) : date;
  const count = view === 'week' ? 7 : 1;
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));
  return {
    view,
    date,
    from: localMidnight(first, timeZone),
    to: localMidnight(addDays(first, count), timeZone),
    days,
  };
}
