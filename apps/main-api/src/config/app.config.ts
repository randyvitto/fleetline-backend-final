import { envBool, envInt, envString } from '@app/shared';
import { isAbsolute, join } from 'node:path';

const DEV_JWT_SECRET = 'dev-insecure-jwt-secret-change-me';

/** main-api settings read from the environment (defaults mirror .env.example). */
export function mainConfig() {
  const nodeEnv = envString('NODE_ENV', 'development');
  const jwtSecret = envString('JWT_SECRET');
  if (nodeEnv === 'production' && (!jwtSecret || jwtSecret === 'change-me')) {
    throw new Error('JWT_SECRET must be set to a strong secret in production');
  }
  const uploadsDir = envString('UPLOADS_DIR', 'uploads');
  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    httpPort: envInt('MAIN_HTTP_PORT', 4000),
    tcpPort: envInt('MAIN_TCP_PORT', 4001),
    paymentTcpHost: envString('PAYMENT_TCP_HOST', 'localhost'),
    paymentTcpPort: envInt('PAYMENT_TCP_PORT', 4003),
    dbName: envString('DB_NAME', 'fleetline'),
    corsOrigins: envString('CORS_ORIGINS', 'http://localhost:5173,http://localhost:3000')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    jwt: {
      secret: jwtSecret && jwtSecret !== 'change-me' ? jwtSecret : DEV_JWT_SECRET,
      usingDevSecret: !jwtSecret || jwtSecret === 'change-me',
      expiresIn: envString('JWT_EXPIRES_IN', '7d'),
    },
    googleClientId: envString('GOOGLE_CLIENT_ID'),
    storage: {
      provider: envString('STORAGE_PROVIDER', 'imgur') === 'local' ? ('local' as const) : ('imgur' as const),
      imgurClientId: envString('IMGUR_CLIENT_ID'),
      uploadsDir: isAbsolute(uploadsDir) ? uploadsDir : join(process.cwd(), uploadsDir),
      publicBaseUrl: envString('PUBLIC_BASE_URL', 'http://localhost:4000').replace(/\/+$/, ''),
    },
    driverDailyFee: envInt('DRIVER_DAILY_FEE', 250000),
    /** Transactional email via the Brevo HTTP API. Empty key = emails are only logged (dev/demo). */
    mail: {
      brevoApiKey: envString('BREVO_API_KEY'),
      fromEmail: envString('MAIL_FROM_EMAIL'),
      fromName: envString('MAIL_FROM_NAME', 'FleetLine'),
    },
    passwordReset: {
      minutes: Math.min(1440, Math.max(5, envInt('PASSWORD_RESET_MINUTES', 30))),
    },
    /** Per-IP rate limits (T-04 flooding, T-06 booking bots). Over the limit: 429. */
    throttle: {
      ttlMs: Math.max(1, envInt('THROTTLE_TTL_SECONDS', 60)) * 1000,
      /** Every HTTP route. */
      limit: Math.max(1, envInt('THROTTLE_LIMIT', 100)),
      /** Login, register, password reset and admin OTP routes (credential guessing). */
      authLimit: Math.max(1, envInt('THROTTLE_AUTH_LIMIT', 10)),
    },
    /** true behind a reverse proxy (Caddy) so rate limits see the real client IP, not the proxy's. */
    trustProxy: envBool('TRUST_PROXY', false),
    /** Admin login second factor: an emailed 6-digit code valid for this many minutes. */
    adminMfa: {
      minutes: Math.min(15, Math.max(1, envInt('ADMIN_MFA_MINUTES', 5))),
    },
    timezone: envString('APP_TIMEZONE', 'Asia/Jakarta'),
    reminders: {
      paymentMinutes: Math.max(1, envInt('PAYMENT_REMINDER_MINUTES', 10)),
      returnHours: Math.max(1, envInt('RETURN_REMINDER_HOURS', 24)),
    },
  };
}

export type MainConfig = ReturnType<typeof mainConfig>;
export const MAIN_CONFIG = 'MAIN_CONFIG';
