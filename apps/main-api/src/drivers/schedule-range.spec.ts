import { addDays, localMidnight, scheduleRange } from './schedule-range';

const TZ = 'Asia/Jakarta';

describe('localMidnight', () => {
  it('is 17:00 UTC of the previous day in Jakarta (UTC+7)', () => {
    expect(localMidnight('2026-12-08', TZ).toISOString()).toBe('2026-12-07T17:00:00.000Z');
  });

  it('is plain midnight in UTC', () => {
    expect(localMidnight('2026-12-08', 'UTC').toISOString()).toBe('2026-12-08T00:00:00.000Z');
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });
});

describe('scheduleRange', () => {
  it('day: local midnight to the next local midnight', () => {
    const r = scheduleRange('2026-12-08', 'day', TZ);
    expect(r.from.toISOString()).toBe('2026-12-07T17:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-12-08T17:00:00.000Z');
    expect(r.days).toEqual(['2026-12-08']);
  });

  it('week: Monday to the next Monday, for a midweek date', () => {
    // 2026-12-09 is a Wednesday
    const r = scheduleRange('2026-12-09', 'week', TZ);
    expect(r.days[0]).toBe('2026-12-07');
    expect(r.days).toHaveLength(7);
    expect(r.days[6]).toBe('2026-12-13');
    expect(r.from.toISOString()).toBe('2026-12-06T17:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-12-13T17:00:00.000Z');
  });

  it('week: a Sunday belongs to the week that started the Monday before', () => {
    const r = scheduleRange('2026-12-13', 'week', TZ);
    expect(r.days[0]).toBe('2026-12-07');
    expect(r.date).toBe('2026-12-13');
  });

  it('week: a Monday starts its own week', () => {
    expect(scheduleRange('2026-12-14', 'week', TZ).days[0]).toBe('2026-12-14');
  });
});
