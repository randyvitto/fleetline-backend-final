import { jakartaDate, nextWeekendJakarta, ongoingRental, tomorrowMorningJakarta } from './seed-dates';

describe('nextWeekendJakarta', () => {
  it('on a Friday returns tomorrow 09:00 WIB to Monday 09:00 WIB', () => {
    // Friday 2026-12-04 13:00 WIB
    const { start, end } = nextWeekendJakarta(new Date('2026-12-04T06:00:00Z'));
    expect(start.toISOString()).toBe('2026-12-05T02:00:00.000Z'); // Sat 09:00 WIB
    expect(end.toISOString()).toBe('2026-12-07T02:00:00.000Z'); // Mon 09:00 WIB
  });

  it('uses the Jakarta date, not the UTC date (Friday 23:30 UTC is already Saturday in Jakarta)', () => {
    // 2026-12-04T23:30Z = Saturday 06:30 WIB -> next Saturday, a week later
    const { start } = nextWeekendJakarta(new Date('2026-12-04T23:30:00Z'));
    expect(start.toISOString()).toBe('2026-12-12T02:00:00.000Z');
  });

  it('on a Sunday returns the coming Saturday', () => {
    const { start } = nextWeekendJakarta(new Date('2026-12-06T05:00:00Z'));
    expect(start.toISOString()).toBe('2026-12-12T02:00:00.000Z');
  });
});

describe('ongoingRental / jakartaDate', () => {
  it('spans now, on the hour', () => {
    const now = new Date('2026-12-04T06:42:10Z');
    const { start, end } = ongoingRental(now);
    expect(start.toISOString()).toBe('2026-12-03T06:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-05T06:00:00.000Z');
    expect(start < now && now < end).toBe(true);
  });

  it('formats the Jakarta calendar date', () => {
    expect(jakartaDate(new Date('2026-12-04T18:00:00Z'))).toBe('2026-12-05');
    expect(jakartaDate(new Date('2026-12-04T06:00:00Z'), 3)).toBe('2029-12-04');
  });
});

describe('tomorrowMorningJakarta', () => {
  it('starts tomorrow 09:00 WIB (Jakarta date) and lasts 2 days', () => {
    // 2026-12-08T18:00Z = Wednesday 01:00 WIB -> Thursday 09:00 WIB
    const { start, end } = tomorrowMorningJakarta(new Date('2026-12-08T18:00:00Z'));
    expect(start.toISOString()).toBe('2026-12-10T02:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-12T02:00:00.000Z');
  });
});
