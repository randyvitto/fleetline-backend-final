import { ApiProperty } from '@nestjs/swagger';

export class LatLngDto {
  /** @example -6.1754 */
  lat: number;
  /** @example 106.8272 */
  lng: number;
}

export class TrackingCarDto {
  id: number;
  brand: string;
  model: string;
  licensePlate: string;
}

export class TrackingDto {
  bookingId: number;
  bookingCode: string;
  car: TrackingCarDto;
  driverName: string | null;
  /** Always true: there is no GPS, the position is computed from pickedUpAt. */
  @ApiProperty({ enum: [true] })
  simulated: true;
  /** Show this next to the map. @example "Simulated route - demo data" */
  label: string;
  /** false once returned (position frozen at returnedAt). */
  active: boolean;
  position: LatLngDto;
  /** Compass heading, 0 = north. */
  headingDeg: number;
  /** 0..1 along the loop (one lap about every 120 s). */
  progress: number;
  /** Area of this car's simulated loop. @example "Kemang - Pondok Indah - Lebak Bulus" */
  routeName: string;
  /** This car's whole loop (closed), to draw as a polyline. Stable per booking. */
  route: LatLngDto[];
  /** Instant the position is computed for. */
  at: Date;
  pickedUpAt: Date;
  returnedAt: Date | null;
}

export class TrackingListDto {
  @ApiProperty({ enum: [true] })
  simulated: true;
  label: string;
  /** Every booking with status in_progress; each carries its own `route`. */
  vehicles: TrackingDto[];
}
