import { Column, Entity } from 'typeorm';
import { SoftDeletableEntity } from '../../common/base.entity';
import {
  CAR_SIZES,
  CarSize,
  FUEL_TYPES,
  FuelType,
  Transmission,
  TRANSMISSIONS,
} from '../../common/enums';

/** Availability is not stored here: it is derived from active bookings. */
@Entity('cars')
export class Car extends SoftDeletableEntity {
  @Column({ type: 'varchar', length: 50 })
  brand: string;

  @Column({ type: 'varchar', length: 50 })
  model: string;

  @Column({ type: 'int' })
  year: number;

  /** Unique among cars that are not deleted (partial index, migration 3). */
  @Column({ type: 'varchar', length: 15 })
  licensePlate: string;

  @Column({ type: 'varchar', length: 30 })
  color: string;

  @Column({ type: 'enum', enum: CAR_SIZES, enumName: 'car_size' })
  size: CarSize;

  @Column({ type: 'enum', enum: FUEL_TYPES, enumName: 'car_fuel_type' })
  fuelType: FuelType;

  @Column({ type: 'enum', enum: TRANSMISSIONS, enumName: 'car_transmission' })
  transmission: Transmission;

  @Column({ type: 'int' })
  seats: number;

  /** Integer IDR per day. */
  @Column({ type: 'int' })
  dailyPrice: number;

  /** Integer IDR, refundable. */
  @Column({ type: 'int', default: 0 })
  depositAmount: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  photoUrl: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
