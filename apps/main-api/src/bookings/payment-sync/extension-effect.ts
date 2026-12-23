import type { PaymentStatus } from '@app/shared';
import type { BookingExtensionStatus } from '../../common/enums';

/**
 * What an extension payment's status means for the extension.
 * - mark_paid: paid while pending -> paid (the new end date stays)
 * - revert: expired/failed while pending -> expired, booking end date and totals restored
 * - manual_refund: paid after the extension was already reverted: logged, not re-applied
 *   (the car may be booked again for those days)
 * - none: still pending, or already applied (idempotent)
 */
export type ExtensionEffect = 'mark_paid' | 'revert' | 'manual_refund' | 'none';

export function extensionEffect(ext: BookingExtensionStatus, payment: PaymentStatus): ExtensionEffect {
  if (payment === 'paid') {
    if (ext === 'pending_payment') return 'mark_paid';
    if (ext === 'expired') return 'manual_refund';
    return 'none';
  }
  if ((payment === 'expired' || payment === 'failed') && ext === 'pending_payment') return 'revert';
  return 'none';
}
