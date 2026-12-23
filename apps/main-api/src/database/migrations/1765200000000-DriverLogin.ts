import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Drivers can log in to see their schedule. Credentials are set by an admin;
 * both columns are nullable so existing drivers stay valid (no credentials =
 * cannot log in). Keep docs/schema.dbml in sync.
 */
export class DriverLogin1765200000000 implements MigrationInterface {
  name = 'DriverLogin1765200000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE drivers
        ADD COLUMN username varchar(50)  NULL,
        ADD COLUMN password varchar(255) NULL`);
    await q.query(`CREATE UNIQUE INDEX drivers_username_key ON drivers (lower(username)) WHERE deleted_at IS NULL`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX IF EXISTS drivers_username_key`);
    await q.query(`ALTER TABLE drivers DROP COLUMN IF EXISTS password, DROP COLUMN IF EXISTS username`);
  }
}
