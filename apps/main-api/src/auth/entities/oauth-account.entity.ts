import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { TimestampedEntity } from '../../common/base.entity';
import { OAUTH_PROVIDERS, OAuthProvider } from '../../common/enums';
import { User } from '../../users/entities/user.entity';

/** Links a Google account (provider_id = Google "sub") to one user. */
@Entity('oauth_accounts')
export class OAuthAccount extends TimestampedEntity {
  @Column({ type: 'int' })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: OAUTH_PROVIDERS, enumName: 'oauth_accounts_providers' })
  provider: OAuthProvider;

  @Column({ type: 'varchar', length: 255 })
  providerId: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;
}
