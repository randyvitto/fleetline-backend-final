import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { Admin } from '../../admins/entities/admin.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { TimestampedEntity } from '../../common/base.entity';
import { INSPECTION_TYPES, InspectionType } from '../../common/enums';

/** Handover check at pickup or return; one of each per booking. */
@Entity('inspections')
export class Inspection extends TimestampedEntity {
  @Column({ type: 'int' })
  bookingId: number;

  @ManyToOne(() => Booking, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking: Booking;

  @Column({ type: 'enum', enum: INSPECTION_TYPES, enumName: 'inspection_type' })
  type: InspectionType;

  @Column({ type: 'int' })
  performedByAdminId: number;

  @ManyToOne(() => Admin)
  @JoinColumn({ name: 'performed_by_admin_id' })
  performedByAdmin: Admin;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  completedAt: Date | null;
}
