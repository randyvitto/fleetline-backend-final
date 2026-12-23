import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { BookingReceiptsDto, PaymentDto } from '../payments/dto/payment.dto';
import { BookingsService } from './bookings.service';
import {
  BookingDto,
  BookingListQueryDto,
  BookingPaymentStatusDto,
  CreateBookingDto,
  CreateBookingResponseDto,
  ExtendBookingDto,
  ExtendBookingResponseDto,
} from './dto/booking.dto';

@ApiTags('bookings')
@Auth('user')
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @ApiOperation({
    summary: 'Book a car for a period and get the Snap payment',
    description:
      'Creates the booking as `pending_payment` (pay before `paymentExpiresAt`, default 120 min) and returns ' +
      '`{ booking, payment }`. Open Midtrans with `payment.snapToken` (snap.pay) or `payment.redirectUrl`. ' +
      'If the payment service is down, `payment` is null: retry with POST /bookings/:id/pay.',
  })
  @ApiUnprocessableEntityResponse({ description: 'Paperwork missing: body has `missing` (same as /me/booking-readiness)' })
  @ApiConflictResponse({ description: '`reason`: car_unavailable (dates taken) or driver_unavailable' })
  @ApiNotFoundResponse({ description: 'Unknown or inactive car' })
  create(@CurrentAuth() auth: AuthContext, @Body() dto: CreateBookingDto): Promise<CreateBookingResponseDto> {
    return this.bookings.create(auth.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Your bookings, newest first (optional ?status=)' })
  list(@CurrentAuth() auth: AuthContext, @Query() query: BookingListQueryDto): Promise<BookingDto[]> {
    return this.bookings.list(auth.id, query.status);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One of your bookings' })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  detail(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<BookingDto> {
    return this.bookings.detail(auth.id, id);
  }

  @Post(':id/pay')
  @HttpCode(200)
  @ApiOperation({
    summary: '(Re)open the Snap payment of what is due',
    description:
      'The booking payment while `pending_payment`, or the payment of a pending extension. ' +
      'Idempotent: returns the same order and token while it is still payable.',
  })
  @ApiConflictResponse({ description: 'Nothing to pay, or the payment window closed' })
  @ApiServiceUnavailableResponse({ description: 'Payment service unreachable: retry' })
  pay(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<PaymentDto> {
    return this.bookings.pay(auth.id, id);
  }

  @Get(':id/payment')
  @ApiOperation({
    summary: 'Payment status for the payment screen (poll this)',
    description:
      'Checks the latest status with Midtrans and applies it: paid -> booking `confirmed` (deposit `held`); ' +
      'expired/failed -> booking `expired`. Show pending / paid / expired from `payment.status` and `bookingStatus`.',
  })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  @ApiServiceUnavailableResponse({ description: 'Payment service unreachable: retry' })
  payment(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<BookingPaymentStatusDto> {
    return this.bookings.paymentStatus(auth.id, id);
  }

  @Get(':id/receipt')
  @ApiOperation({
    summary: 'Receipts of the paid payments (booking, then extensions)',
    description: 'Stored when the payment was paid, so it works even when Midtrans is unreachable.',
  })
  @ApiNotFoundResponse({ description: 'Not found, not yours, or nothing paid yet' })
  @ApiServiceUnavailableResponse({ description: 'Payment service unreachable: retry' })
  receipt(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<BookingReceiptsDto> {
    return this.bookings.receipts(auth.id, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancel an unpaid booking',
    description: 'Only `pending_payment` bookings. The car is released immediately.',
  })
  @ApiConflictResponse({ description: 'Already paid, cancelled, expired or completed' })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  cancel(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<BookingDto> {
    return this.bookings.cancel(auth.id, id);
  }

  @Post(':id/extend')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Extend a confirmed or ongoing rental',
    description:
      'Checks the next reservation of the car (and driver) first. Applies the new end date immediately and returns ' +
      'an extension payment for the extra days only (no extra deposit). If that payment expires or fails, the end ' +
      'date and totals are reverted. One unpaid extension at a time.',
  })
  @ApiBadRequestResponse({ description: 'newEndDate invalid, not after the current end, in the past, or over 30 days in total' })
  @ApiConflictResponse({
    description:
      '`reason`: next_reservation or driver_unavailable (body has `maxExtendableUntil`), extension_pending, ' +
      'car_unavailable; or the booking is not confirmed/in_progress',
  })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  extend(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ExtendBookingDto,
  ): Promise<ExtendBookingResponseDto> {
    return this.bookings.extend(auth.id, id, dto.newEndDate);
  }
}
