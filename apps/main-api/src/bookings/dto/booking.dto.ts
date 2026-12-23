import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, IsString, Min } from 'class-validator';
import { Trim } from '../../common/transformers';
import { QuoteDto } from '../pricing/quote.dto';
import { PeriodQueryDto } from '../../cars/dto/car-query.dto';
import {
  BOOKING_EXTENSION_STATUSES,
  BOOKING_STATUSES,
  BookingExtensionStatus,
  BookingStatus,
  DEPOSIT_STATUSES,
  DepositStatus,
  Transmission,
  TRANSMISSIONS,
} from '../../common/enums';
import { PaymentDto } from '../../payments/dto/payment.dto';

/** POST /bookings: a car and the period (same rules as the car search). */
export class CreateBookingDto extends PeriodQueryDto {
  /** From GET /cars/available. @example 2 */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  carId: number;
}

export class BookingListQueryDto {
  @ApiPropertyOptional({ enum: BOOKING_STATUSES })
  @IsOptional()
  @IsIn(BOOKING_STATUSES)
  status?: BookingStatus;
}

export class BookingCarDto {
  id: number;
  brand: string;
  model: string;
  licensePlate: string;
  color: string;
  seats: number;
  @ApiProperty({ enum: TRANSMISSIONS })
  transmission: Transmission;
  photoUrl: string | null;
}

export class BookingDriverDto {
  id: number;
  name: string;
  phoneNumber: string;
  photoUrl: string | null;
}

export class BookingDto {
  id: number;
  /** Also the Midtrans order id. @example "FL-7K3Q9M" */
  bookingCode: string;
  @ApiProperty({ enum: BOOKING_STATUSES })
  status: BookingStatus;
  @ApiProperty({ enum: DEPOSIT_STATUSES })
  depositStatus: DepositStatus;
  depositNote: string | null;
  startDate: Date;
  endDate: Date;
  days: number;
  withDriver: boolean;
  car: BookingCarDto;
  /** Assigned automatically when withDriver. */
  driver: BookingDriverDto | null;
  /** Price snapshot taken at booking time: rental and refundable deposit as separate lines. */
  price: QuoteDto;
  /** Pay before this, or the booking expires and the car is released. */
  paymentExpiresAt: Date | null;
  pickedUpAt: Date | null;
  returnedAt: Date | null;
  /** Extensions, oldest first. At most one is pending_payment. */
  extensions: ExtensionDto[];
  createdAt: Date;
}

export class CreateBookingResponseDto {
  booking: BookingDto;
  /** null when the payment service is unreachable: retry with POST /bookings/:id/pay. */
  payment: PaymentDto | null;
}

/** GET /bookings/:id/payment: what the payment screen polls. */
export class BookingPaymentStatusDto {
  bookingId: number;
  bookingCode: string;
  /** pending_payment while unpaid; confirmed once paid; expired when the window closed. */
  @ApiProperty({ enum: BOOKING_STATUSES })
  bookingStatus: BookingStatus;
  @ApiProperty({ enum: DEPOSIT_STATUSES })
  depositStatus: DepositStatus;
  paymentExpiresAt: Date | null;
  /** null when no payment was created yet (POST /bookings/:id/pay). */
  payment: PaymentDto | null;
  /** The most recent extension, if any (its status is refreshed too). */
  latestExtension: ExtensionDto | null;
  /** Payment of latestExtension; null if none or not created yet. */
  extensionPayment: PaymentDto | null;
}

/** POST /bookings/:id/extend */
export class ExtendBookingDto {
  /** ISO 8601, after the current endDate. Max 30 days in total. @example "2026-12-15T09:00:00+07:00" */
  @IsISO8601()
  newEndDate: string;
}

export class ExtensionDto {
  id: number;
  /** Midtrans order id: `<bookingCode>-X<id>`. */
  orderId: string | null;
  previousEndDate: Date;
  newEndDate: Date;
  extraDays: number;
  /** Extra rental (+ driver fee) for the extra days, integer IDR. No extra deposit. */
  extraAmount: number;
  /** pending_payment -> paid | expired (expired = end date reverted). */
  @ApiProperty({ enum: BOOKING_EXTENSION_STATUSES })
  status: BookingExtensionStatus;
  /** Pay before this or the extension is reverted. */
  paymentExpiresAt: Date;
  createdAt: Date;
}

export class ExtendBookingResponseDto {
  /** Already shows the new end date and totals. */
  booking: BookingDto;
  extension: ExtensionDto;
  /** null when the payment service is unreachable: retry with POST /bookings/:id/pay. */
  payment: PaymentDto | null;
}

export class BookingCustomerDto {
  id: number;
  name: string;
  email: string;
  phoneNumber: string | null;
}

/** Admin view of a booking: the customer is included. */
export class AdminBookingDto extends BookingDto {
  customer: BookingCustomerDto;
}

export class AdminBookingListQueryDto extends BookingListQueryDto {
  /** Exact booking code, e.g. read from the customer's screen. @example "FL-7K3Q9M" */
  @IsOptional()
  @Trim()
  @IsString()
  bookingCode?: string;
}
