/**
 * Side-effect module: import it FIRST in each app's main.ts so that every
 * later module (including decorator arguments evaluated at import time)
 * sees the values from `.env`. Existing environment variables win, so
 * Docker/CI env is never overridden. A missing `.env` is fine.
 */
import { existsSync } from 'node:fs';

const envFile = process.env.ENV_FILE ?? '.env';
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
