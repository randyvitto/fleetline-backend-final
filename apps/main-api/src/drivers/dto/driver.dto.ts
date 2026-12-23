import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Length, Matches } from 'class-validator';
import { normalizePhone, PHONE_PATTERN } from '../../auth/dto/register.dto';
import { DRIVER_STATUSES, DriverStatus } from '../../common/enums';
import { Normalize, ToBoolean, Trim } from '../../common/transformers';
import { DrivingLicenseDto } from '../../documents/dto/driving-license.dto';

/** Login names: lowercase letters, digits, dot, dash, underscore. */
export const DRIVER_USERNAME_PATTERN = /^[a-z0-9._-]{3,50}$/;
const USERNAME_MESSAGE = 'username must be 3-50 characters: lowercase letters, digits, . _ -';

/** multipart/form-data body of POST /admin/drivers (photo optional). */
export class CreateDriverDto {
  /** @example "Budi Santoso (FICTIONAL)" */
  @Trim()
  @IsString()
  @Length(2, 100)
  name: string;

  /** @example "+6281200000001" */
  @Transform(normalizePhone)
  @Matches(PHONE_PATTERN, { message: 'phoneNumber must be 8-15 digits, optionally starting with +' })
  phoneNumber: string;

  /** Driver app login (case-insensitive, unique). @example "budi" */
  @Normalize()
  @Matches(DRIVER_USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  username: string;

  /** 8 to 72 characters. Give it to the driver; they log in with POST /auth/driver/login. @example "driver123" */
  @IsString()
  @Length(8, 72)
  password: string;

  @ApiProperty({ type: 'string', format: 'binary', required: false, description: 'Driver photo (JPEG/PNG/WebP, max 5 MB)' })
  photo?: unknown;
}

/** PATCH /admin/drivers/:id */
export class UpdateDriverDto {
  /** off_duty drivers are never auto-assigned. on_trip/available are also set by pickup/return. */
  @ApiProperty({ enum: DRIVER_STATUSES, required: false })
  @IsOptional()
  @IsIn(DRIVER_STATUSES)
  status?: DriverStatus;

  /** false retires the driver (never assigned again). */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  /** Change the login name. */
  @IsOptional()
  @Normalize()
  @Matches(DRIVER_USERNAME_PATTERN, { message: USERNAME_MESSAGE })
  username?: string;

  /** Reset the password (8 to 72 characters). */
  @IsOptional()
  @IsString()
  @Length(8, 72)
  password?: string;
}

export class DriverDto {
  id: number;
  name: string;
  /** null = no login yet (set one with PATCH /admin/drivers/:id). */
  username: string | null;
  phoneNumber: string;
  photoUrl: string | null;
  @ApiProperty({ enum: DRIVER_STATUSES })
  status: DriverStatus;
  isActive: boolean;
  /** Active licence; a driver needs one to be useful. */
  drivingLicense: DrivingLicenseDto | null;
  createdAt: Date;
}
