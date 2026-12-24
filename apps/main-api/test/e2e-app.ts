import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { dbConnectionEnv } from '@app/shared';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { MAIN_CONFIG, MainConfig } from '../src/config/app.config';
import { runSeed } from '../src/database/seed/seed';
import { configureHttpApp } from '../src/http-setup';
import { MailMessage, MailService } from '../src/mail/mail.service';

/** A separate database, so the e2e run never touches the demo data. */
export const E2E_DB = process.env.E2E_DB_NAME || 'fleetline_e2e';

/** Creates the e2e database once (needs a Postgres user allowed to CREATE DATABASE). */
async function ensureDatabase(): Promise<void> {
  const admin = new DataSource({ type: 'postgres', ...dbConnectionEnv(), database: 'postgres' });
  await admin.initialize();
  try {
    const rows: unknown[] = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [E2E_DB]);
    if (rows.length === 0) await admin.query(`CREATE DATABASE "${E2E_DB.replace(/"/g, '')}"`);
  } finally {
    await admin.destroy();
  }
}

export interface E2eApp {
  app: INestApplication;
  http: () => ReturnType<typeof request>;
  /** Every email the app tried to send (the real MailService is replaced). */
  mails: MailMessage[];
  config: MainConfig;
}

/**
 * Boots the real AppModule (all guards, pipes, controllers, services) on the
 * e2e database with the demo seed. Only outgoing email is replaced by a
 * recorder, so tests can read the codes that would have been emailed.
 * `env` overrides settings such as rate limits for one test file.
 */
export async function createE2eApp(env: Record<string, string> = {}): Promise<E2eApp> {
  Object.assign(process.env, { NODE_ENV: 'test', DB_NAME: E2E_DB, STORAGE_PROVIDER: 'local', ...env });
  await ensureDatabase();

  const mails: MailMessage[] = [];
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue({
      configured: true,
      send: async (m: MailMessage) => {
        mails.push(m);
        return true;
      },
    })
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  const config = app.get<MainConfig>(MAIN_CONFIG);
  configureHttpApp(app, config);
  await app.init();
  await runSeed(app.get(DataSource));

  return { app, http: () => request(app.getHttpServer()), mails, config };
}

/** The 6-digit code in the last email sent to `to`. */
export function lastCodeSentTo(mails: MailMessage[], to: string): string {
  const mail = [...mails].reverse().find((m) => m.to === to);
  const code = mail?.text.match(/\b(\d{6})\b/)?.[1];
  if (!code) throw new Error(`No 6-digit code emailed to ${to}`);
  return code;
}

/** A valid rental period a few days ahead, for GET /cars. */
export function futurePeriod(): { startDate: string; endDate: string } {
  const day = 24 * 3600_000;
  const start = new Date(Date.now() + 3 * day);
  return { startDate: start.toISOString(), endDate: new Date(start.getTime() + 2 * day).toISOString() };
}
