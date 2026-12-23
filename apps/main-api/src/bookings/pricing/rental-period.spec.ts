import { localDate, rentalDays, validateRentalPeriod } from './rental-period';

const now = new Date('2026-12-05T02:00:00Z'); // Sat 09:00 WIB

describe('rentalDays', () => {
  it('rounds partial days up and never returns less than 1', () => {
    expect(rentalDays(new Date('2026-12-05T02:00Z'), new Date('2026-12-07T02:00Z'))).toBe(2);
    expect(rentalDays(new Date('2026-12-05T02:00Z'), new Date('2026-12-07T03:00Z'))).toBe(3);
    expect(rentalDays(new Date('2026-12-05T02:00Z'), new Date('2026-12-05T05:00Z'))).toBe(1);
  });
});

describe('validateRentalPeriod', () => {
  it('accepts a weekend in the future', () => {
    const r = validateRentalPeriod('2026-12-12T09:00:00+07:00', '2026-12-14T09:00:00+07:00', now);
    expect(r.errors).toEqual([]);
    expect(r.period?.days).toBe(2);
  });

  it('tolerates a start a couple of minutes ago (date picker "now")', () => {
    expect(validateRentalPeriod('2026-12-05T01:58:00Z', '2026-12-06T02:00:00Z', now).errors).toEqual([]);
  });

  it('rejects a start in the past, end before start and invalid dates', () => {
    expect(validateRentalPeriod('2026-12-04T02:00:00Z', '2026-12-06T02:00:00Z', now).errors).toEqual([
      'startDate must not be in the past',
    ]);
    expect(validateRentalPeriod('2026-12-06T02:00:00Z', '2026-12-06T02:00:00Z', now).errors).toEqual([
      'endDate must be after startDate',
    ]);
    expect(validateRentalPeriod('soon', '2026-12-06T02:00:00Z', now).errors).toEqual([
      'startDate is not a valid date',
    ]);
  });

  it('allows exactly 30 days and rejects 31', () => {
    expect(validateRentalPeriod('2026-12-06T02:00:00Z', '2027-01-05T02:00:00Z', now).errors).toEqual([]);
    expect(validateRentalPeriod('2026-12-06T02:00:00Z', '2027-01-05T03:00:00Z', now).errors).toEqual([
      'A rental can last at most 30 days',
    ]);
  });
});

describe('localDate', () => {
  it('uses the given timezone', () => {
    expect(localDate(new Date('2026-12-05T18:00:00Z'), 'Asia/Jakarta')).toBe('2026-12-06');
    expect(localDate(new Date('2026-12-05T18:00:00Z'), 'UTC')).toBe('2026-12-05');
  });
});
