/** Pure extension pricing. All amounts are integer IDR. */
import type { PaymentItem } from '@app/shared';
import { MAX_RENTAL_DAYS, rentalDays } from './rental-period';

/** The booking fields an extension reads and changes (its price snapshot). */
export interface ExtendableBooking {
  startDate: Date;
  endDate: Date;
  days: number;
  withDriver: boolean;
  dailyPrice: number;
  rentalAmount: number;
  driverFee: number;
}

export interface ExtensionQuote {
  previousEndDate: Date;
  newEndDate: Date;
  /** Charged days added; at least 1. */
  extraDays: number;
  /** Total days of the booking after the extension. */
  totalDays: number;
  extraRental: number;
  extraDriverFee: number;
  /** extraRental + extraDriverFee. No extra deposit. */
  extraAmount: number;
}

/**
 * Prices an extension with the booking's own snapshot rates (the price the
 * customer agreed to, even if the car's price changed since). The driver rate
 * is driverFee / days. Throws a readable message when the new end is invalid.
 */
export function quoteExtension(b: ExtendableBooking, newEndDate: Date): ExtensionQuote {
  if (Number.isNaN(newEndDate.getTime())) throw new Error('newEndDate is not a valid date');
  if (newEndDate.getTime() <= b.endDate.getTime()) throw new Error('newEndDate must be after the current end date');
  const totalDays = rentalDays(b.startDate, newEndDate);
  if (totalDays > MAX_RENTAL_DAYS) throw new Error(`A rental can last at most ${MAX_RENTAL_DAYS} days in total`);
  // A few extra hours inside an already-charged day still count as one day.
  const extraDays = Math.max(1, totalDays - b.days);
  const extraRental = b.dailyPrice * extraDays;
  const extraDriverFee = b.withDriver ? driverDailyRate(b) * extraDays : 0;
  return {
    previousEndDate: b.endDate,
    newEndDate,
    extraDays,
    totalDays: b.days + extraDays,
    extraRental,
    extraDriverFee,
    extraAmount: extraRental + extraDriverFee,
  };
}

/** New booking fields once the extension is applied. */
export function applyExtension(b: ExtendableBooking, q: ExtensionQuote): Pick<ExtendableBooking, 'endDate' | 'days' | 'rentalAmount' | 'driverFee'> {
  return {
    endDate: q.newEndDate,
    days: b.days + q.extraDays,
    rentalAmount: b.rentalAmount + q.extraRental,
    driverFee: b.driverFee + q.extraDriverFee,
  };
}

/** Booking fields after undoing an unpaid extension (exact inverse of applyExtension). */
export function revertExtension(
  b: ExtendableBooking,
  ext: { previousEndDate: Date; extraDays: number },
): Pick<ExtendableBooking, 'endDate' | 'days' | 'rentalAmount' | 'driverFee'> {
  const rate = driverDailyRate(b);
  return {
    endDate: ext.previousEndDate,
    days: b.days - ext.extraDays,
    rentalAmount: b.rentalAmount - b.dailyPrice * ext.extraDays,
    driverFee: b.driverFee - (b.withDriver ? rate * ext.extraDays : 0),
  };
}

/** Snap items for an extension: extra rental, optional extra driver fee, never a deposit. */
export function extensionPaymentItems(carName: string, q: ExtensionQuote): PaymentItem[] {
  const label = `+${q.extraDays} day${q.extraDays === 1 ? '' : 's'}`;
  const suffix = ` (${label})`;
  const prefix = 'Extension ';
  const room = 50 - prefix.length - suffix.length;
  const name = carName.length > room ? `${carName.slice(0, Math.max(0, room - 1))}.` : carName;
  const items: PaymentItem[] = [{ id: 'extension_rental', name: `${prefix}${name}${suffix}`, price: q.extraRental, quantity: 1 }];
  if (q.extraDriverFee > 0) {
    items.push({ id: 'extension_driver_fee', name: `Driver extension (${label})`, price: q.extraDriverFee, quantity: 1 });
  }
  return items;
}

function driverDailyRate(b: ExtendableBooking): number {
  return b.withDriver && b.days > 0 ? Math.round(b.driverFee / b.days) : 0;
}
