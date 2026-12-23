import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsISO8601, IsOptional, Max, Min } from 'class-validator';
import { CAR_SIZES, CarSize, FUEL_TYPES, FuelType, Transmission, TRANSMISSIONS } from '../../common/enums';
import { ToBoolean } from '../../common/transformers';

/** The rental period: every customer listing starts from dates. */
export class PeriodQueryDto {
  /** ISO 8601 with offset. Not in the past. @example "2026-12-12T09:00:00+07:00" */
  @IsISO8601()
  startDate: string;

  /** ISO 8601, after startDate, max 30 days later. @example "2026-12-14T09:00:00+07:00" */
  @IsISO8601()
  endDate: string;

  /** Include a company driver (adds the driver fee; a free driver is required). Default false. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  withDriver?: boolean = false;
}

/** Period + optional filters, shared by GET /cars and GET /cars/available. */
export class CarSearchQueryDto extends PeriodQueryDto {
  /** Minimum number of seats. @example 7 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  seats?: number;

  @ApiPropertyOptional({ enum: TRANSMISSIONS })
  @IsOptional()
  @IsIn(TRANSMISSIONS)
  transmission?: Transmission;

  @ApiPropertyOptional({ enum: CAR_SIZES })
  @IsOptional()
  @IsIn(CAR_SIZES)
  size?: CarSize;

  @ApiPropertyOptional({ enum: FUEL_TYPES })
  @IsOptional()
  @IsIn(FUEL_TYPES)
  fuelType?: FuelType;

  /**
   * Max car rental for the whole period in IDR (daily price x days).
   * The driver fee and the refundable deposit are not counted. @example 1000000
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  maxBudget?: number;
}

/** Optional period on GET /cars/:id to get availability + quote. */
export class CarDetailQueryDto {
  @ApiProperty({ required: false, example: '2026-12-12T09:00:00+07:00' })
  @IsOptional()
  @IsISO8601()
  startDate?: string;

  @ApiProperty({ required: false, example: '2026-12-14T09:00:00+07:00' })
  @IsOptional()
  @IsISO8601()
  endDate?: string;

  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  withDriver?: boolean = false;
}
