import { createHash, timingSafeEqual } from 'node:crypto';
import { PaymentItem, PaymentStatus } from '@app/shared';

/** The fields of a Midtrans HTTP notification / status response we rely on. */
export interface MidtransTransaction {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key?: string;
  transaction_status?: string;
  fraud_status?: string;
  payment_type?: string;
  transaction_id?: string;
  transaction_time?: string;
  settlement_time?: string;
  status_message?: string;
  [key: string]: unknown;
}

/**
 * signature_key = SHA512(order_id + status_code + gross_amount + key),
 * computed from the strings exactly as Midtrans sent them
 * (gross_amount looks like "150000.00"). The key is the server key, or the
 * separate "Signature Secret Key" on newer Midtrans dashboards.
 */
export function computeSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
): string {
  return createHash('sha512').update(orderId + statusCode + grossAmount + serverKey).digest('hex');
}

/** True when the notification was signed with any of the (non-empty) keys. */
export function verifySignature(n: Partial<MidtransTransaction>, keys: string | string[]): boolean {
  const candidates = (Array.isArray(keys) ? keys : [keys]).filter((k) => !!k);
  if (
    candidates.length === 0 ||
    typeof n.order_id !== 'string' ||
    typeof n.status_code !== 'string' ||
    typeof n.gross_amount !== 'string' ||
    typeof n.signature_key !== 'string'
  ) {
    return false;
  }
  const actual = Buffer.from(n.signature_key.toLowerCase());
  return candidates.some((key) => {
    const expected = Buffer.from(computeSignature(n.order_id!, n.status_code!, n.gross_amount!, key));
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  });
}

/**
 * Midtrans transaction_status (+ fraud_status) -> our payment status.
 * Returns null for states we deliberately ignore (refund, chargeback, unknown).
 */
export function mapMidtransStatus(
  transactionStatus: string | undefined,
  fraudStatus?: string,
): PaymentStatus | null {
  switch (transactionStatus) {
    case 'settlement':
      return 'paid';
    case 'capture':
      if (fraudStatus === 'challenge') return 'pending';
      // Card capture without fraud_status counts as accepted.
      return fraudStatus === undefined || fraudStatus === 'accept' ? 'paid' : 'failed';
    case 'pending':
    case 'authorize':
      return 'pending';
    case 'expire':
      return 'expired';
    case 'deny':
    case 'cancel':
    case 'failure':
      return 'failed';
    case 'refund':
    case 'partial_refund':
    case 'chargeback':
    case 'partial_chargeback':
    default:
      return null;
  }
}

/** Midtrans order_id: max 50 chars of alphanumerics, dash, underscore, tilde, dot. */
export const ORDER_ID_PATTERN = /^[A-Za-z0-9\-_~.]{1,50}$/;

export function isValidOrderId(orderId: unknown): orderId is string {
  return typeof orderId === 'string' && ORDER_ID_PATTERN.test(orderId);
}

export function grossAmount(items: PaymentItem[]): number {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

/** Snap limits item id and name to 50 characters. */
export function toSnapItems(items: PaymentItem[]) {
  return items.map((item) => ({
    id: item.id.slice(0, 50),
    name: item.name.slice(0, 50),
    price: item.price,
    quantity: item.quantity,
  }));
}
