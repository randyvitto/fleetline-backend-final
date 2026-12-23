/** Small typed readers for process.env with defaults (defaults mirror .env.example). */

export function envString(name: string, fallback = ''): string {
  const value = process.env[name];
  return value === undefined || value === '' ? fallback : value;
}

export function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) throw new Error(`Environment variable ${name} must be an integer, got "${raw}"`);
  return n;
}

export function envBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

/** Midtrans Snap rejects expiry durations under 5 minutes. */
export const MIN_PAYMENT_WINDOW_MINUTES = 5;

export function paymentWindowMinutes(): number {
  return Math.max(MIN_PAYMENT_WINDOW_MINUTES, envInt('PAYMENT_WINDOW_MINUTES', 120));
}

export interface DbConnectionEnv {
  host: string;
  port: number;
  username: string;
  password: string;
}

export function dbConnectionEnv(): DbConnectionEnv {
  return {
    host: envString('DB_HOST', 'localhost'),
    port: envInt('DB_PORT', 5432),
    username: envString('DB_USER', 'fleetline'),
    password: envString('DB_PASSWORD', 'fleetline'),
  };
}
