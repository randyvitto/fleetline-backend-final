import { CreatePaymentRequest, PAYMENT_PURPOSES } from '@app/shared';
import { grossAmount, isValidOrderId } from '../midtrans/midtrans.utils';

const isPositiveInt = (n: unknown) => Number.isInteger(n) && (n as number) > 0;
const isNonNegativeInt = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;

/** Returns a list of problems; empty means the request is valid. */
export function validateCreatePaymentRequest(req: Partial<CreatePaymentRequest> | undefined): string[] {
  if (!req || typeof req !== 'object') return ['request body is required'];
  const errors: string[] = [];
  if (!isValidOrderId(req.orderId)) errors.push('orderId must be 1-50 chars of [A-Za-z0-9-_~.]');
  if (!isPositiveInt(req.bookingId)) errors.push('bookingId must be a positive integer');
  if (!PAYMENT_PURPOSES.includes(req.purpose as never)) errors.push('purpose must be booking|extension');
  if (req.expiryMinutes !== undefined && !isPositiveInt(req.expiryMinutes)) {
    errors.push('expiryMinutes must be a positive integer');
  }
  if (!Array.isArray(req.items) || req.items.length === 0) {
    errors.push('items must be a non-empty array');
  } else {
    req.items.forEach((item, i) => {
      if (!item || typeof item.id !== 'string' || !item.id) errors.push(`items[${i}].id is required`);
      if (!item || typeof item.name !== 'string' || !item.name) errors.push(`items[${i}].name is required`);
      if (!item || !isNonNegativeInt(item.price)) errors.push(`items[${i}].price must be an integer >= 0`);
      if (!item || !isPositiveInt(item.quantity)) errors.push(`items[${i}].quantity must be an integer >= 1`);
    });
    if (errors.length === 0 && grossAmount(req.items) <= 0) errors.push('total amount must be > 0');
  }
  if (req.customer !== undefined) {
    if (typeof req.customer?.firstName !== 'string' || typeof req.customer?.email !== 'string') {
      errors.push('customer needs firstName and email');
    }
  }
  return errors;
}
