import { ApiProperty } from '@nestjs/swagger';
import { QuoteDto } from '../../bookings/pricing/quote.dto';
import { CAR_SIZES, CarSize, FUEL_TYPES, FuelType, Transmission, TRANSMISSIONS } from '../../common/enums';

export class CarDto {
  id: number;
  brand: string;
  model: string;
  year: number;
  licensePlate: string;
  color: string;
  @ApiProperty({ enum: CAR_SIZES })
  size: CarSize;
  @ApiProperty({ enum: FUEL_TYPES })
  fuelType: FuelType;
  @ApiProperty({ enum: TRANSMISSIONS })
  transmission: Transmission;
  seats: number;
  /** Integer IDR per day. */
  dailyPrice: number;
  /** Integer IDR, refundable. */
  depositAmount: number;
  photoUrl: string | null;
  isActive: boolean;
}

export class CarInPeriodDto extends CarDto {
  /** Free for the whole period (and, with withDriver, a driver is free too). Always true on /cars/available. */
  available: boolean;
  quote: QuoteDto;
}

export class CarSearchResponseDto {
  startDate: Date;
  endDate: Date;
  days: number;
  withDriver: boolean;
  /** With withDriver=true: whether a driver is free for the period. null otherwise. */
  driverAvailable: boolean | null;
  count: number;
  /** Cheapest first. */
  cars: CarInPeriodDto[];
}

export class CarAvailabilityDto {
  startDate: Date;
  endDate: Date;
  /** false if the car (or, withDriver, every driver) is taken for the period. */
  available: boolean;
  driverAvailable: boolean | null;
  quote: QuoteDto;
}

export class CarDetailDto extends CarDto {
  /** Only when startDate and endDate were given. */
  availability?: CarAvailabilityDto;
}
