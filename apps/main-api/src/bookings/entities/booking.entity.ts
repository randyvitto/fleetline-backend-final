import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { Car } from '../../cars/entities/car.entity';
import { TimestampedEntity } from '../../common/base.entity';
import {
  BOOKING_STATUSES,
  BookingStatus,
  DEPOSIT_STATUSES,
  DepositStatus,
} from '../../common/enums';
import { Driver } from '../../drivers/entities/driver.entity';
import { User } from '../../users/entities/user.entity';

/**
 * A rental. Price fields are a snapshot of the quote at booking time.
 * No soft delete: bookings are a record; cancelled/expired/completed
 * status releases the car via the exclusion constraints.
 */
@Entity('bookings')
export class Booking extends TimestampedEntity {
  @Column({ type: 'varchar', length: 20, unique: true })
  bookingCode: string;

  @Column({ type: 'int' })
  userId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'int' })
  carId: number;

  @ManyToOne(() => Car)
  @JoinColumn({ name: 'car_id' })
  car: Car;

  @Column({ type: 'int', nullable: true })
  driverId: number | null;

  @ManyToOne(() => Driver, { nullable: true })
  @JoinColumn({ name: 'driver_id' })
  driver: Driver | null;

  @Column({ type: 'timestamptz' })
  startDate: Date;

  @Column({ type: 'timestamptz' })
  endDate: Date;

  @Column({ type: 'boolean', default: false })
  withDriver: boolean;

  @Column({ type: 'int' })
  days: number;

  @Column({ type: 'int' })
  dailyPrice: number;

  @Column({ type: 'int' })
  rentalAmount: number;

  @Column({ type: 'int', default: 0 })
  driverFee: number;

  @Column({ type: 'int', default: 0 })
  depositAmount: number;

  @Column({ type: 'enum', enum: BOOKING_STATUSES, enumName: 'booking_status', default: 'pending_payment' })
  status: BookingStatus;

  @Column({ type: 'enum', enum: DEPOSIT_STATUSES, enumName: 'deposit_status', default: 'unpaid' })
  depositStatus: DepositStatus;

  @Column({ type: 'text', nullable: true })
  depositNote: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  paymentExpiresAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  pickedUpAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  returnedAt: Date | null;
}
