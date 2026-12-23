import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsISO8601, IsOptional, Matches } from 'class-validator';
import { BookingCarDto } from '../../bookings/dto/booking.dto';
import { BookingStatus } from '../../common/enums';
import { SCHEDULE_VIEWS, ScheduleView } from '../schedule-range';
import { SELF_SERVICE_DRIVER_STATUSES, SelfServiceDriverStatus } from '../driver-status';

/** Booking statuses a driver sees: paid and later. Unpaid, cancelled and expired bookings are hidden. */
export const DRIVER_VISIBLE_STATUSES = ['confirmed', 'in_progress', 'completed'] as const satisfies readonly BookingStatus[];
export type DriverVisibleStatus = (typeof DRIVER_VISIBLE_STATUSES)[number];

/** PATCH /driver/me/status */
export class UpdateMyDriverStatusDto {
  /** available: can be assigned to new bookings; off_duty: not assigned. Already assigned bookings stay assigned. */
  @ApiProperty({ enum: SELF_SERVICE_DRIVER_STATUSES })
  @IsIn(SELF_SERVICE_DRIVER_STATUSES)
  status: SelfServiceDriverStatus;
}

/** GET /driver/schedule */
export class DriverScheduleQueryDto {
  /** Calendar date in the app timezone (Asia/Jakarta). Default: today. @example "2026-12-08" */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  date?: string;

  /** day: that date; week: Monday to Sunday containing it. */
  @ApiPropertyOptional({ enum: SCHEDULE_VIEWS, default: 'week' })
  @IsOptional()
  @IsIn(SCHEDULE_VIEWS)
  view?: ScheduleView = 'week';
}

/** One booking in the driver's schedule. No prices or documents. */
export class DriverBookingSummaryDto {
  id: number;
  bookingCode: string;
  @ApiProperty({ enum: DRIVER_VISIBLE_STATUSES })
  status: DriverVisibleStatus;
  startDate: Date;
  endDate: Date;
  days: number;
  car: BookingCarDto;
  customerName: string;
}

export class DriverScheduleDto {
  @ApiProperty({ enum: SCHEDULE_VIEWS })
  view: ScheduleView;
  /** The requested date, 'YYYY-MM-DD'. */
  date: string;
  /** Start of the range (local midnight, inclusive). */
  from: Date;
  /** End of the range (local midnight, exclusive). */
  to: Date;
  /** Calendar days of the range ('YYYY-MM-DD'), for drawing the day/week grid. */
  days: string[];
  /** Bookings overlapping the range, earliest start first. A multi-day trip appears once. */
  bookings: DriverBookingSummaryDto[];
}

export class DriverBookingCustomerDto {
  name: string;
  /** For coordinating the pickup. */
  phoneNumber: string | null;
}

export class DriverBookingDetailDto extends DriverBookingSummaryDto {
  withDriver: boolean;
  customer: DriverBookingCustomerDto;
  /** When the car was handed over (pickup completed). */
  pickedUpAt: Date | null;
  /** When the car came back (return completed). */
  returnedAt: Date | null;
  /** When the operator completed the pickup inspection, if done. */
  pickupInspectionCompletedAt: Date | null;
  /** When the operator completed the return inspection, if done. */
  returnInspectionCompletedAt: Date | null;
}
