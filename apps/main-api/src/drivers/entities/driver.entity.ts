import { Column, Entity } from 'typeorm';
import { SoftDeletableEntity } from '../../common/base.entity';
import { DRIVER_STATUSES, DriverStatus } from '../../common/enums';

/** Company-provided driver (not a customer account; logs in with credentials set by an admin). */
@Entity('drivers')
export class Driver extends SoftDeletableEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** Login name, unique (case-insensitive). null = this driver cannot log in. */
  @Column({ type: 'varchar', length: 50, nullable: true })
  username: string | null;

  /** bcrypt hash. Never selected unless asked for. */
  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  password: string | null;

  @Column({ type: 'varchar', length: 20 })
  phoneNumber: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  photoUrl: string | null;

  @Column({ type: 'enum', enum: DRIVER_STATUSES, enumName: 'driver_status', default: 'available' })
  status: DriverStatus;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
