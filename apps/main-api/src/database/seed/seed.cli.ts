import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../database.config';
import { runSeed } from './seed';

/** Entry for `node dist/apps/main-api/main seed`: migrate, seed, exit. */
export async function runSeedCli(): Promise<void> {
  const logger = new Logger('Seed');
  const dataSource = new DataSource(databaseOptions()); // migrationsRun: true
  try {
    await dataSource.initialize();
    await runSeed(dataSource, logger);
    logger.log('Seed finished');
  } catch (err) {
    logger.error(`Seed failed: ${err instanceof Error ? err.stack : String(err)}`);
    process.exitCode = 1;
  } finally {
    if (dataSource.isInitialized) await dataSource.destroy();
  }
}
