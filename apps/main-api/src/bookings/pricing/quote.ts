/** Pure pricing. All amounts are integer IDR. */

export interface QuoteInput {
  dailyPrice: number;
  depositAmount: number;
}

export interface QuoteLine {
  id: 'rental' | 'driver_fee' | 'deposit';
  label: string;
  amount: number;
  refundable: boolean;
}

export interface Quote {
  days: number;
  withDriver: boolean;
  dailyPrice: number;
  rentalAmount: number;
  driverFee: number;
  depositAmount: number;
  /** rental + driver fee: what the period costs, excluding the refundable deposit. */
  rentalTotal: number;
  /** rental + driver fee + deposit. */
  totalDue: number;
  /** Rental total and refundable deposit are always separate lines. */
  lines: QuoteLine[];
}

export function computeQuote(car: QuoteInput, days: number, withDriver: boolean, driverDailyFee: number): Quote {
  if (!Number.isInteger(days) || days < 1) throw new Error(`days must be a positive integer, got ${days}`);
  return quoteFromAmounts({
    days,
    withDriver,
    dailyPrice: car.dailyPrice,
    rentalAmount: car.dailyPrice * days,
    driverFee: withDriver ? driverDailyFee * days : 0,
    depositAmount: car.depositAmount,
  });
}

/** Rebuilds the breakdown from stored amounts (a booking's price snapshot). */
export function quoteFromAmounts(a: {
  days: number;
  withDriver: boolean;
  dailyPrice: number;
  rentalAmount: number;
  driverFee: number;
  depositAmount: number;
}): Quote {
  const dayLabel = `${a.days} day${a.days === 1 ? '' : 's'}`;
  const lines: QuoteLine[] = [{ id: 'rental', label: `Rental (${dayLabel})`, amount: a.rentalAmount, refundable: false }];
  if (a.withDriver) {
    lines.push({ id: 'driver_fee', label: `Driver (${dayLabel})`, amount: a.driverFee, refundable: false });
  }
  lines.push({ id: 'deposit', label: 'Refundable deposit', amount: a.depositAmount, refundable: true });
  return {
    days: a.days,
    withDriver: a.withDriver,
    dailyPrice: a.dailyPrice,
    rentalAmount: a.rentalAmount,
    driverFee: a.driverFee,
    depositAmount: a.depositAmount,
    rentalTotal: a.rentalAmount + a.driverFee,
    totalDue: a.rentalAmount + a.driverFee + a.depositAmount,
    lines,
  };
}

/**
 * Snap item_details for a booking: rental, optional driver fee and a separate
 * refundable deposit line. Names are kept within Midtrans' 50 characters.
 */
export function bookingPaymentItems(carName: string, q: Quote): { id: string; name: string; price: number; quantity: number }[] {
  const dayLabel = `${q.days} day${q.days === 1 ? '' : 's'}`;
  const fit = (prefix: string, suffix: string) => {
    const room = 50 - prefix.length - suffix.length;
    const name = carName.length > room ? `${carName.slice(0, Math.max(0, room - 1))}.` : carName;
    return `${prefix}${name}${suffix}`;
  };
  const items = [{ id: 'rental', name: fit('Rental ', ` (${dayLabel})`), price: q.rentalAmount, quantity: 1 }];
  if (q.withDriver) items.push({ id: 'driver_fee', name: `Driver (${dayLabel})`, price: q.driverFee, quantity: 1 });
  // A zero-deposit car still gets no zero-price line (Snap rejects price 0 items in some channels).
  if (q.depositAmount > 0) items.push({ id: 'deposit', name: 'Refundable deposit', price: q.depositAmount, quantity: 1 });
  return items;
}
