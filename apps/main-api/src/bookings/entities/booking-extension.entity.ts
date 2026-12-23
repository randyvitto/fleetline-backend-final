import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { TimestampedEntity } from '../../common/base.entity';
import { BOOKING_EXTENSION_STATUSES, BookingExtensionStatus } from '../../common/enums';
import { Booking } from './booking.entity';

/** A request to move a booking's end date later, paid separately (no extra deposit). */
@Entity('booking_extensions')
export class BookingExtension extends TimestampedEntity {
  @Column({ type: 'int' })
  bookingId: number;

  @ManyToOne(() => Booking, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  @Column({ type: 'timestamptz' })
  previousEndDate: Date;

  @Column({ type: 'timestamptz' })
  newEndDate: Date;

  @Column({ type: 'int' })
  extraDays: number;

  /** Integer IDR for the extra days only. */
  @Column({ type: 'int' })
  extraAmount: number;

  /** `<bookingCode>-X<id>`; set right after insert, hence nullable. */
  @Column({ type: 'varchar', length: 50, nullable: true, unique: true })
  orderId: string | null;

  @Column({
    type: 'enum',
    enum: BOOKING_EXTENSION_STATUSES,
    enumName: 'booking_extension_status',
    default: 'pending_payment',
  })
  status: BookingExtensionStatus;
}
