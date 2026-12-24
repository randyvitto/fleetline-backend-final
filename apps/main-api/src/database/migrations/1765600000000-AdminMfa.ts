import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin login second factor (threat T-02, requirement SR-02): after the
 * password, a 6-digit code is emailed to the admin. admins.email is where the
 * code goes; admin_login_challenges keeps one row per login attempt with only
 * a sha256 hash of the code. Keep docs/schema.dbml in sync.
 */
export class AdminMfa1765600000000 implements MigrationInterface {
  name = 'AdminMfa1765600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE admins ADD COLUMN email varchar(255) NULL`);
    await q.query(`
      CREATE TABLE admin_login_challenges (
        id          uuid PRIMARY KEY,
        admin_id    integer NOT NULL REFERENCES admins (id) ON DELETE CASCADE,
        code_hash   char(64) NOT NULL,
        expires_at  timestamptz NOT NULL,
        attempts    integer NOT NULL DEFAULT 0,
        used_at     timestamptz NULL,
        created_at  timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(`CREATE INDEX admin_login_challenges_admin_idx ON admin_login_challenges (admin_id)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS admin_login_challenges`);
    await q.query(`ALTER TABLE admins DROP COLUMN IF EXISTS email`);
  }
}
