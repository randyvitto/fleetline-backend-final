import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/**
 * One admin sign-in waiting for its emailed 6-digit code (second factor).
 * The id is a random UUID handed to the client; only sha256 of
 * "<challengeId>:<code>" is stored, never the code itself.
 */
@Entity('admin_login_challenges')
export class AdminLoginChallenge {
  @PrimaryColumn({ type: 'uuid' })
  id: string;

  @Column({ type: 'int' })
  adminId: number;

  @Column({ type: 'char', length: 64 })
  codeHash: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  /** Wrong guesses so far; the challenge is closed (usedAt) at MAX_CODE_ATTEMPTS. */
  @Column({ type: 'int', default: 0 })
  attempts: number;

  /** Set when the code was accepted, replaced by a newer login, or closed after too many wrong guesses. */
  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
