import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cars can be soft-deleted: the licence plate must only be unique among
 * cars that are not deleted, so a plate can be registered again. Same name
 * as the old constraint so error mapping stays unchanged. Keep
 * docs/schema.dbml in sync.
 */
export class CarPlatePartialUnique1765300000000 implements MigrationInterface {
  name = 'CarPlatePartialUnique1765300000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE cars DROP CONSTRAINT cars_license_plate_key`);
    await q.query(`CREATE UNIQUE INDEX cars_license_plate_key ON cars (license_plate) WHERE deleted_at IS NULL`);
  }

  public async down(q: QueryRunner): Promise<void> {
    // Fails if a deleted car shares its plate with a live one: resolve those rows first.
    await q.query(`DROP INDEX cars_license_plate_key`);
    await q.query(`ALTER TABLE cars ADD CONSTRAINT cars_license_plate_key UNIQUE (license_plate)`);
  }
}
