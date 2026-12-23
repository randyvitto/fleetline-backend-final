/** DI tokens for the TCP ClientProxy each app holds to the other. */
export const PAYMENT_SERVICE = 'PAYMENT_SERVICE';
export const MAIN_API_SERVICE = 'MAIN_API_SERVICE';

/** Request/response patterns: main-api -> payment-service (`client.send`). */
export const PaymentPatterns = {
  CREATE: 'payments.create',
  GET: 'payments.get',
  REFRESH: 'payments.refresh',
  LIST_BY_BOOKING: 'payments.listByBooking',
} as const;

/** Event patterns: payment-service -> main-api (`client.emit`). */
export const PaymentEvents = {
  STATUS_CHANGED: 'payment.status_changed',
} as const;
