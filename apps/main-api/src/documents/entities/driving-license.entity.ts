import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { SoftDeletableEntity } from '../../common/base.entity';
import { Driver } from '../../drivers/entities/driver.entity';
import { User } from '../../users/entities/user.entity';

/** Driving licence (SIM). Owned by exactly one user OR one driver (DB CHECK). */
@Entity('driving_licenses')
export class DrivingLicense extends SoftDeletableEntity {
  @Column({ type: 'int', nullable: true })
  userId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @Column({ type: 'int', nullable: true })
  driverId: number | null;

  @ManyToOne(() => Driver, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'driver_id' })
  driver: Driver | null;

  /** varchar: SIM numbers exceed int4 and may start with 0. */
  @Column({ type: 'varchar', length: 50 })
  number: string;

  /** ISO 3166-1 alpha-2, e.g. "ID". */
  @Column({ type: 'varchar', length: 2 })
  issuingCountry: string;

  @Column({ type: 'varchar', length: 500 })
  photoUrl: string;

  /** Postgres `date` -> 'YYYY-MM-DD' string (no timezone shift). */
  @Column({ type: 'date' })
  issueDate: string;

  @Column({ type: 'date' })
  expiryDate: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
