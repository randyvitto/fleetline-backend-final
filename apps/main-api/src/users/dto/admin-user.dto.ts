import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { normalizePhone, PHONE_PATTERN, RegisterDto } from '../../auth/dto/register.dto';
import { Normalize, ToBoolean, Trim } from '../../common/transformers';
import { DrivingLicenseDto } from '../../documents/dto/driving-license.dto';
import { IdentityDocumentDto } from '../../documents/dto/identity-document.dto';
import { UserProfileDto } from './user-profile.dto';

/** GET /admin/users */
export class AdminUserListQueryDto {
  /** Matches name, email or phone number (case-insensitive, partial). */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  search?: string;

  /** Only active (true) or only disabled (false) accounts. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

/** POST /admin/users: same rules as self-registration. */
export class AdminCreateUserDto extends RegisterDto {}

/** PATCH /admin/users/:id. Send only the fields to change. */
export class AdminUpdateUserDto {
  @IsOptional()
  @Trim()
  @IsString()
  @Length(2, 100)
  name?: string;

  /** Must stay unique. A linked Google account keeps working (it is linked by Google id, not email). */
  @IsOptional()
  @Normalize()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  /** Send an empty string to remove the phone number. @example "+6281234567890" */
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : normalizePhone({ value })))
  @Matches(PHONE_PATTERN, { message: 'phoneNumber must be 8-15 digits, optionally starting with +' })
  phoneNumber?: string | null;

  /** false locks the account out immediately (existing tokens stop working). */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;

  /** Set a new password (8 to 72 characters). Also gives Google-only users a password. */
  @IsOptional()
  @IsString()
  @Length(8, 72)
  password?: string;
}

export class AdminUserDto extends UserProfileDto {
  isActive: boolean;
  updatedAt: Date;
}

export class AdminUserListDto {
  items: AdminUserDto[];
  /** All matching users (for the pager). */
  total: number;
  page: number;
  limit: number;
}

export class UserBookingCountsDto {
  total: number;
  /** pending_payment, confirmed or in_progress: such users cannot be deleted. */
  active: number;
}

export class AdminUserDetailDto extends AdminUserDto {
  identityDocuments: IdentityDocumentDto[];
  drivingLicense: DrivingLicenseDto | null;
  bookings: UserBookingCountsDto;
}
