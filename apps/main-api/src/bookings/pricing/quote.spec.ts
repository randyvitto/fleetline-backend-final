import { bookingPaymentItems, computeQuote, quoteFromAmounts } from './quote';

const avanza = { dailyPrice: 450_000, depositAmount: 1_000_000 };

describe('computeQuote', () => {
  it('self-drive: rental = daily price x days, deposit separate', () => {
    const q = computeQuote(avanza, 2, false, 250_000);
    expect(q.rentalAmount).toBe(900_000);
    expect(q.driverFee).toBe(0);
    expect(q.depositAmount).toBe(1_000_000);
    expect(q.rentalTotal).toBe(900_000);
    expect(q.totalDue).toBe(1_900_000);
    expect(q.lines.map((l) => l.id)).toEqual(['rental', 'deposit']);
  });

  it('with driver: adds a driver fee per day as its own line', () => {
    const q = computeQuote(avanza, 3, true, 250_000);
    expect(q.driverFee).toBe(750_000);
    expect(q.rentalTotal).toBe(1_350_000 + 750_000);
    expect(q.totalDue).toBe(1_350_000 + 750_000 + 1_000_000);
    expect(q.lines.map((l) => l.id)).toEqual(['rental', 'driver_fee', 'deposit']);
  });

  it('marks only the deposit as refundable and lines add up to totalDue', () => {
    const q = computeQuote(avanza, 2, true, 250_000);
    expect(q.lines.filter((l) => l.refundable).map((l) => l.label)).toEqual(['Refundable deposit']);
    expect(q.lines.reduce((s, l) => s + l.amount, 0)).toBe(q.totalDue);
    expect(q.lines[0].label).toBe('Rental (2 days)');
    expect(computeQuote(avanza, 1, false, 0).lines[0].label).toBe('Rental (1 day)');
  });

  it('rebuilds the same breakdown from a stored snapshot', () => {
    const q = computeQuote(avanza, 2, true, 250_000);
    expect(quoteFromAmounts(q)).toEqual(q);
  });

  it('rejects non-positive or fractional days', () => {
    expect(() => computeQuote(avanza, 0, false, 0)).toThrow();
    expect(() => computeQuote(avanza, 1.5, false, 0)).toThrow();
  });
});

describe('bookingPaymentItems', () => {
  it('sends rental, driver fee and a separate refundable deposit line that add up to the total', () => {
    const q = computeQuote(avanza, 2, true, 250_000);
    const items = bookingPaymentItems('Toyota Avanza 1.5 G CVT', q);
    expect(items.map((i) => i.id)).toEqual(['rental', 'driver_fee', 'deposit']);
    expect(items[0].name).toBe('Rental Toyota Avanza 1.5 G CVT (2 days)');
    expect(items[2].name).toBe('Refundable deposit');
    expect(items.reduce((s, i) => s + i.price * i.quantity, 0)).toBe(q.totalDue);
  });

  it('keeps names within 50 characters and skips a zero deposit', () => {
    const q = computeQuote({ dailyPrice: 100_000, depositAmount: 0 }, 10, false, 0);
    const items = bookingPaymentItems('Very Long Brand Name With An Even Longer Model Name Edition', q);
    expect(items).toHaveLength(1);
    expect(items[0].name.length).toBeLessThanOrEqual(50);
    expect(items[0].name.endsWith('(10 days)')).toBe(true);
  });
});
