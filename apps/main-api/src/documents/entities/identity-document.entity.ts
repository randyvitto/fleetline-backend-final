import { Column, Entity, JoinColumn, ManyToOne } from 'typeorm';
import { SoftDeletableEntity } from '../../common/base.entity';
import { IDENTITY_DOCUMENT_TYPES, IdentityDocumentType } from '../../common/enums';
import { User } from '../../users/entities/user.entity';

/** KTP or passport. Passport requires expiry_date (DB CHECK). */
@Entity('identity_documents')
export class IdentityDocument extends SoftDeletableEntity {
  @Column({ type: 'int' })
  userId: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'enum', enum: IDENTITY_DOCUMENT_TYPES, enumName: 'identity_document_type' })
  type: IdentityDocumentType;

  @Column({ type: 'varchar', length: 50 })
  number: string;

  @Column({ type: 'varchar', length: 2 })
  issuingCountry: string;

  @Column({ type: 'varchar', length: 500 })
  photoUrl: string;

  /** 'YYYY-MM-DD'; NULL for KTP. */
  @Column({ type: 'date', nullable: true })
  expiryDate: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;
}
