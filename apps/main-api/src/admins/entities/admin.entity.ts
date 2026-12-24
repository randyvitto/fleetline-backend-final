import { Column, Entity } from 'typeorm';
import { ADMIN_ROLES, AdminRole } from '../../common/enums';
import { SoftDeletableEntity } from '../../common/base.entity';

@Entity('admins')
export class Admin extends SoftDeletableEntity {
  @Column({ type: 'varchar', length: 50 })
  username: string;

  /** bcrypt hash. Never selected unless asked for. */
  @Column({ type: 'varchar', length: 255, select: false })
  password: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** Where the sign-in code (second factor) is emailed. An admin without one cannot log in. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'enum', enum: ADMIN_ROLES, enumName: 'admin_role', default: 'operator' })
  role: AdminRole;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
