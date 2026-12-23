import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import {
  CAR_ZONES,
  CarZone,
  DAMAGE_TYPES,
  DamageType,
  INSPECTION_TYPES,
  InspectionType,
} from '../../common/enums';
import { ToBoolean, Trim } from '../../common/transformers';

export const DEPOSIT_DECISIONS = ['refund', 'withhold'] as const;
export type DepositDecision = (typeof DEPOSIT_DECISIONS)[number];
export const ZONE_STATUSES = ['pre_existing', 'new_damage', 'clear'] as const;

/** Optional notes, used when starting an inspection or completing pickup. */
export class InspectionNotesDto {
  /** Free text for the whole inspection, e.g. fuel level, mileage. @example "Fuel full, 42,180 km" */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

/** multipart/form-data body of POST /admin/inspections/:id/marks. */
export class AddMarkDto {
  /** The zone tapped on the car outline. */
  @ApiProperty({ enum: CAR_ZONES })
  @IsIn(CAR_ZONES)
  zone: CarZone;

  /** true when this photo shows damage. Default false (photo of an intact zone). */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  hasDamage?: boolean = false;

  /** Required when hasDamage is true; ignored otherwise. */
  @ApiProperty({ enum: DAMAGE_TYPES, required: false })
  @ValidateIf((o: AddMarkDto) => o.hasDamage === true)
  @IsIn(DAMAGE_TYPES, { message: `damageType must be one of ${DAMAGE_TYPES.join(', ')} when hasDamage is true` })
  damageType?: DamageType;

  /** @example "3 cm scratch below the handle" */
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: 'string', format: 'binary', description: 'Required. Photo of the zone (JPEG/PNG/WebP, max 5 MB)' })
  photo?: unknown;
}

/** POST /admin/bookings/:id/return */
export class CompleteReturnDto extends InspectionNotesDto {
  /** refund: deposit goes back to the renter; withhold: kept (e.g. new damage). Recorded only, no automatic refund. */
  @ApiProperty({ enum: DEPOSIT_DECISIONS })
  @IsIn(DEPOSIT_DECISIONS)
  depositDecision: DepositDecision;

  /** Required when withholding. @example "New dent on the rear bumper" */
  @ValidateIf((o: CompleteReturnDto) => o.depositDecision === 'withhold' || o.depositNote !== undefined)
  @Trim()
  @IsString({ message: 'depositNote is required when withholding the deposit' })
  @IsNotEmpty({ message: 'depositNote is required when withholding the deposit' })
  @MaxLength(1000)
  depositNote?: string;
}

export class MarkDto {
  id: number;
  @ApiProperty({ enum: CAR_ZONES })
  zone: CarZone;
  hasDamage: boolean;
  @ApiProperty({ enum: DAMAGE_TYPES, nullable: true })
  damageType: DamageType | null;
  note: string | null;
  photoUrl: string;
  /** When the photo was recorded (server time): the "dated" proof. */
  takenAt: Date;
}

export class InspectionDto {
  id: number;
  bookingId: number;
  @ApiProperty({ enum: INSPECTION_TYPES })
  type: InspectionType;
  /** Operator who performed it. */
  performedBy: { id: number; name: string };
  notes: string | null;
  /** null while marks can still be added. */
  completedAt: Date | null;
  createdAt: Date;
  /** Oldest first. */
  marks: MarkDto[];
}

export class BookingInspectionsDto {
  bookingId: number;
  bookingCode: string;
  pickup: InspectionDto | null;
  return: InspectionDto | null;
}

export class ZoneComparisonDto {
  @ApiProperty({ enum: CAR_ZONES })
  zone: CarZone;
  /** pre_existing: flagged at pickup; new_damage: flagged only at return; clear: no damage flagged. */
  @ApiProperty({ enum: ZONE_STATUSES })
  status: 'pre_existing' | 'new_damage' | 'clear';
  pickup: MarkDto[];
  return: MarkDto[];
}

export class ComparisonSummaryDto {
  pre_existing: number;
  new_damage: number;
  clear: number;
}

export class InspectionComparisonDto {
  bookingId: number;
  bookingCode: string;
  pickupCompletedAt: Date | null;
  returnCompletedAt: Date | null;
  /** Every zone of the outline, in a fixed order. */
  zones: ZoneComparisonDto[];
  summary: ComparisonSummaryDto;
}
