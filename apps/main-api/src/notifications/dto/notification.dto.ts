import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { NOTIFICATION_TYPES, NotificationType } from '../../common/enums';
import { ToBoolean } from '../../common/transformers';

export class NotificationListQueryDto {
  /** Only unread notifications. Default false. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  unread?: boolean = false;
}

export class NotificationDto {
  id: number;
  bookingId: number | null;
  @ApiProperty({ enum: NOTIFICATION_TYPES })
  type: NotificationType;
  title: string;
  /** Times are written in the app timezone (Asia/Jakarta). */
  message: string;
  read: boolean;
  readAt: Date | null;
  createdAt: Date;
}

export class JobsRunDto {
  /** Unpaid bookings expired in this run. */
  expiredBookings: number;
  /** Unpaid extensions reverted in this run. */
  revertedExtensions: number;
  paymentReminders: number;
  returnReminders: number;
}
