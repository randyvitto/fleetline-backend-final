/**
 * Contracts shared by main-api and payment-service over TCP.
 * Plain interfaces (no decorators): they describe JSON on the wire,
 * so dates travel as ISO strings.
 */

export const PAYMENT_STATUSES = ['pending', 'paid', 'expired', 'failed'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_PURPOSES = ['booking', 'extension'] as const;
export type PaymentPurpose = (typeof PAYMENT_PURPOSES)[number];

export const PAYMENT_ENVIRONMENTS = ['sandbox', 'production', 'mock'] as const;
export type PaymentEnvironment = (typeof PAYMENT_ENVIRONMENTS)[number];

/** One Snap `item_details` line. `price` is integer IDR. */
export interface PaymentItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

export interface PaymentCustomer {
  firstName: string;
  email: string;
  phone?: string | null;
}

/** payments.create */
export interface CreatePaymentRequest {
  /** Max 50 chars, [A-Za-z0-9-_~.]. Idempotency key. */
  orderId: string;
  bookingId: number;
  purpose: PaymentPurpose;
  items: PaymentItem[];
  customer?: PaymentCustomer;
  /** Optional; payment-service clamps to >= 5 and defaults to PAYMENT_WINDOW_MINUTES. */
  expiryMinutes?: number;
}

/** payments.get / payments.refresh */
export interface PaymentOrderRequest {
  orderId: string;
}

/** payments.listByBooking */
export interface ListPaymentsByBookingRequest {
  bookingId: number;
}

export interface PaymentReceipt {
  receiptNumber: string;
  orderId: string;
  bookingId: number;
  purpose: PaymentPurpose;
  items: PaymentItem[];
  amount: number;
  paymentType: string | null;
  transactionId: string | null;
  paidAt: string;
  environment: PaymentEnvironment;
}

/** What payment-service returns for every request pattern. */
export interface PaymentView {
  orderId: string;
  bookingId: number;
  purpose: PaymentPurpose;
  amount: number;
  items: PaymentItem[];
  status: PaymentStatus;
  snapToken: string | null;
  redirectUrl: string | null;
  expiresAt: string;
  paidAt: string | null;
  paymentType: string | null;
  environment: PaymentEnvironment;
  receipt: PaymentReceipt | null;
  createdAt: string;
  updatedAt: string;
}

/** payment.status_changed */
export interface PaymentStatusChangedEvent {
  orderId: string;
  bookingId: number;
  purpose: PaymentPurpose;
  previousStatus: PaymentStatus;
  status: PaymentStatus;
  amount: number;
  paidAt: string | null;
  occurredAt: string;
}

/** Shape of errors thrown by payment-service as RpcException payloads. */
export interface PaymentRpcError {
  statusCode: number;
  message: string;
}
