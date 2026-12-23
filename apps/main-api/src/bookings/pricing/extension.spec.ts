import { applyExtension, extensionPaymentItems, quoteExtension, revertExtension } from './extension';

const start = new Date('2026-12-12T02:00:00Z');
const end = new Date('2026-12-14T02:00:00Z'); // 2 days
const selfDrive = {
  startDate: start,
  endDate: end,
  days: 2,
  withDriver: false,
  dailyPrice: 300_000,
  rentalAmount: 600_000,
  driverFee: 0,
};
const withDriver = { ...selfDrive, withDriver: true, driverFee: 500_000 }; // 250k/day
const plusDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

describe('quoteExtension', () => {
  it('charges the extra days at the snapshot daily price, no deposit', () => {
    const q = quoteExtension(selfDrive, plusDays(end, 2));
    expect(q).toMatchObject({ extraDays: 2, totalDays: 4, extraRental: 600_000, extraDriverFee: 0, extraAmount: 600_000 });
  });

  it('adds the driver fee per extra day when the booking has a driver', () => {
    const q = quoteExtension(withDriver, plusDays(end, 1));
    expect(q).toMatchObject({ extraDays: 1, extraRental: 300_000, extraDriverFee: 250_000, extraAmount: 550_000 });
  });

  it('charges at least one day for a few extra hours', () => {
    const q = quoteExtension(selfDrive, new Date(end.getTime() + 3 * 3600_000));
    expect(q.extraDays).toBe(1);
  });

  it('rejects a new end that is not later, invalid, or over 30 days in total', () => {
    expect(() => quoteExtension(selfDrive, end)).toThrow('after the current end date');
    expect(() => quoteExtension(selfDrive, new Date('nope'))).toThrow('not a valid date');
    expect(() => quoteExtension(selfDrive, plusDays(start, 31))).toThrow('at most 30 days');
    expect(() => quoteExtension(selfDrive, plusDays(start, 30))).not.toThrow();
  });
});

describe('applyExtension / revertExtension', () => {
  it('revert is the exact inverse of apply', () => {
    for (const b of [selfDrive, withDriver]) {
      const q = quoteExtension(b, plusDays(end, 3));
      const applied = { ...b, ...applyExtension(b, q) };
      expect(applied).toMatchObject({ days: 5, endDate: plusDays(end, 3) });
      const reverted = { ...applied, ...revertExtension(applied, { previousEndDate: end, extraDays: q.extraDays }) };
      expect(reverted).toEqual(b);
    }
  });
});

describe('extensionPaymentItems', () => {
  it('lists the extra rental and driver lines, never a deposit, names within 50 chars', () => {
    const items = extensionPaymentItems('Mitsubishi Xpander Ultimate Limited Edition Black', quoteExtension(withDriver, plusDays(end, 2)));
    expect(items.map((i) => i.id)).toEqual(['extension_rental', 'extension_driver_fee']);
    expect(items.reduce((s, i) => s + i.price, 0)).toBe(1_100_000);
    for (const i of items) expect(i.name.length).toBeLessThanOrEqual(50);
  });
});
