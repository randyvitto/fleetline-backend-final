import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';
import { CAR_SIZES, CarSize, FUEL_TYPES, FuelType, Transmission, TRANSMISSIONS } from '../../common/enums';
import { ToBoolean, Trim } from '../../common/transformers';

/** "b  1101 flt" -> "B 1101 FLT" */
const normalizePlate = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, ' ') : value;

/** JSON or multipart/form-data (optional `photo`). Numbers may arrive as strings. */
export class CreateCarDto {
  /** @example "Toyota" */
  @Trim()
  @IsString()
  @Length(1, 50)
  brand: string;

  /** @example "Avanza 1.5 G CVT" */
  @Trim()
  @IsString()
  @Length(1, 50)
  model: string;

  /** @example 2023 */
  @Type(() => Number)
  @IsInt()
  @Min(1990)
  @Max(2100)
  year: number;

  /** Unique. @example "B 1201 FLT" */
  @Transform(normalizePlate)
  @Matches(/^[A-Z0-9 ]{3,15}$/, { message: 'licensePlate must be 3-15 letters, digits or spaces' })
  licensePlate: string;

  /** @example "White" */
  @Trim()
  @IsString()
  @Length(1, 30)
  color: string;

  @ApiProperty({ enum: CAR_SIZES })
  @IsIn(CAR_SIZES)
  size: CarSize;

  @ApiProperty({ enum: FUEL_TYPES })
  @IsIn(FUEL_TYPES)
  fuelType: FuelType;

  @ApiProperty({ enum: TRANSMISSIONS })
  @IsIn(TRANSMISSIONS)
  transmission: Transmission;

  /** @example 7 */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  seats: number;

  /** Integer IDR per day. @example 450000 */
  @Type(() => Number)
  @IsInt()
  @Min(1)
  dailyPrice: number;

  /** Integer IDR, refundable. @example 1000000 */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  depositAmount: number;

  @ApiPropertyOptional({ type: 'string', format: 'binary', description: 'Car photo (JPEG/PNG/WebP, max 5 MB)' })
  photo?: unknown;
}

export class UpdateCarDto extends PartialType(CreateCarDto) {
  /** false hides the car from listings without deleting it. */
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  isActive?: boolean;
}
