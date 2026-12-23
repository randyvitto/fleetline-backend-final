import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Password reset by 6-digit code instead of a link. Codes are looked up per
 * user (hash of "<userId>:<code>"), so the global unique on token_hash goes;
 * attempts counts wrong guesses (the code closes after 5).
 * Keep docs/schema.dbml in sync.
 */
export class ResetCodeAttempts1765500000000 implements MigrationInterface {
  name = 'ResetCodeAttempts1765500000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE password_reset_tokens DROP CONSTRAINT IF EXISTS password_reset_tokens_token_hash_key`);
    await q.query(`ALTER TABLE password_reset_tokens ADD COLUMN attempts integer NOT NULL DEFAULT 0`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE password_reset_tokens DROP COLUMN IF EXISTS attempts`);
    // Codes may share hashes across rows: drop them before restoring the unique.
    await q.query(`DELETE FROM password_reset_tokens`);
    await q.query(`ALTER TABLE password_reset_tokens ADD CONSTRAINT password_reset_tokens_token_hash_key UNIQUE (token_hash)`);
  }
}
