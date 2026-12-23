import { PaymentStatus } from '@app/shared';

/**
 * Allowed payment status transitions.
 * - `paid` is terminal and never moves backwards.
 * - `pending` may move to any final state.
 * - `expired`/`failed` may only become `paid`: our cron can expire an order
 *   moments before Midtrans settles it; Midtrans is the source of truth and
 *   main-api then flags the booking for a manual refund.
 */
export function canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
  if (from === to) return false;
  if (from === 'paid') return false;
  if (from === 'pending') return true;
  return to === 'paid';
}
