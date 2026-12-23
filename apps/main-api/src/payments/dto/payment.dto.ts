import { ApiProperty } from '@nestjs/swagger';
import { PAYMENT_ENVIRONMENTS, PAYMENT_PURPOSES, PAYMENT_STATUSES, PaymentView } from '@app/shared';

export class PaymentItemDto {
  /** rental | driver_fee | deposit */
  id: string;
  /** As shown on the Midtrans page, e.g. "Refundable deposit". */
  name: string;
  /** Integer IDR. */
  price: number;
  quantity: number;
}

/** A payment as the frontend needs it to open Midtrans Snap. */
export class PaymentDto {
  /** Midtrans order_id: the booking code (extensions: <code>-X<id>). */
  orderId: string;
  @ApiProperty({ enum: PAYMENT_PURPOSES })
  purpose: 'booking' | 'extension';
  /** Integer IDR, sum of items. */
  amount: number;
  items: PaymentItemDto[];
  /** pending -> paid | expired | failed */
  @ApiProperty({ enum: PAYMENT_STATUSES })
  status: 'pending' | 'paid' | 'expired' | 'failed';
  /** Pass to `window.snap.pay(snapToken)` (snap.js loaded with the client key). */
  snapToken: string | null;
  /** Alternative to snap.pay: open this URL (also used by the offline mock page). */
  redirectUrl: string | null;
  expiresAt: string;
  paidAt: string | null;
  /** e.g. bank_transfer, qris, gopay, mock */
  paymentType: string | null;
  @ApiProperty({ enum: PAYMENT_ENVIRONMENTS })
  environment: 'sandbox' | 'production' | 'mock';
}

export function toPaymentDto(p: PaymentView): PaymentDto {
  return {
    orderId: p.orderId,
    purpose: p.purpose,
    amount: p.amount,
    items: p.items,
    status: p.status,
    snapToken: p.snapToken,
    redirectUrl: p.redirectUrl,
    expiresAt: p.expiresAt,
    paidAt: p.paidAt,
    paymentType: p.paymentType,
    environment: p.environment,
  };
}

/** Stored by payment-service when a payment is paid: works without Midtrans being reachable. */
export class ReceiptDto {
  /** @example "RCPT-FL-7K3Q9M" */
  receiptNumber: string;
  orderId: string;
  @ApiProperty({ enum: PAYMENT_PURPOSES })
  purpose: 'booking' | 'extension';
  /** Rental, optional driver fee and the refundable deposit as separate lines. */
  items: PaymentItemDto[];
  /** Integer IDR. */
  amount: number;
  paymentType: string | null;
  transactionId: string | null;
  paidAt: string;
  @ApiProperty({ enum: PAYMENT_ENVIRONMENTS })
  environment: 'sandbox' | 'production' | 'mock';
}

export class BookingReceiptsDto {
  bookingId: number;
  bookingCode: string;
  /** e.g. "Toyota Avanza" */
  carName: string;
  startDate: Date;
  endDate: Date;
  /** The booking payment first, then any paid extensions. */
  receipts: ReceiptDto[];
  /** Sum of all receipts, integer IDR. */
  totalPaid: number;
}
