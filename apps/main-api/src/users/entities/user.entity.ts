import { Column, Entity } from 'typeorm';
import { SoftDeletableEntity } from '../../common/base.entity';

@Entity('users')
export class User extends SoftDeletableEntity {
  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** Stored lowercase; unique among non-deleted users. */
  @Column({ type: 'varchar', length: 255 })
  email: string;

  /** bcrypt hash; NULL for Google-only users. Never selected unless asked for. */
  @Column({ type: 'varchar', length: 255, nullable: true, select: false })
  password: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phoneNumber: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /** Set by a password reset (self-service or admin). Tokens issued before it are rejected. */
  @Column({ type: 'timestamptz', nullable: true })
  passwordChangedAt: Date | null;
}
