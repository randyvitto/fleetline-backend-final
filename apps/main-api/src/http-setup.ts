import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync } from 'node:fs';
import { MainConfig } from './config/app.config';

/**
 * The HTTP security settings of main-api, shared by main.ts and the e2e
 * security tests so the tests exercise exactly what production runs.
 */
export function configureHttpApp(app: NestExpressApplication, config: MainConfig): void {
  // Browsers may call the API only from the configured frontends (CORS_ORIGINS).
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  // Behind Caddy every request comes from the proxy: trust one hop so per-IP rate limits see the client.
  if (config.trustProxy) app.set('trust proxy', 1);
  // Local image storage (fallback when Imgur is unavailable).
  mkdirSync(config.storage.uploadsDir, { recursive: true });
  app.useStaticAssets(config.storage.uploadsDir, {
    prefix: '/uploads/',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  });
  // Server-side validation of every body/query (SR-07): unknown fields are stripped, types converted.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
