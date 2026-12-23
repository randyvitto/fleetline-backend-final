import type { PaymentStatus } from '@app/shared';
import type { BookingStatus } from '../../common/enums';

/**
 * What a booking payment's status means for the booking.
 * - confirm: paid while pending_payment -> confirmed, deposit held
 * - expire: expired/failed while pending_payment -> expired (releases the car)
 * - manual_refund: paid, but the booking was already expired/cancelled. Never
 *   resurrected (the car may be rebooked): logged for a manual refund.
 * - none: nothing to do (still pending, or already applied). Makes both paths
 *   (event + refresh) idempotent.
 */
export type PaymentEffect = 'confirm' | 'expire' | 'manual_refund' | 'none';

export function paymentEffect(booking: BookingStatus, payment: PaymentStatus): PaymentEffect {
  if (payment === 'paid') {
    if (booking === 'pending_payment') return 'confirm';
    if (booking === 'expired' || booking === 'cancelled') return 'manual_refund';
    return 'none';
  }
  if ((payment === 'expired' || payment === 'failed') && booking === 'pending_payment') return 'expire';
  return 'none';
}
