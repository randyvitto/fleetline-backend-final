import '@app/shared/config/load-env';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { NestExpressApplication } from '@nestjs/platform-express';
import { mkdirSync } from 'node:fs';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { mainConfig } from './config/app.config';
import { runSeedCli } from './database/seed/seed.cli';

async function bootstrap() {
  const config = mainConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({ origin: config.corsOrigins, credentials: true });
  // Local image storage (fallback when Imgur is unavailable).
  mkdirSync(config.storage.uploadsDir, { recursive: true });
  app.useStaticAssets(config.storage.uploadsDir, {
    prefix: '/uploads/',
    index: false,
    dotfiles: 'deny',
    setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
  });
  if (config.jwt.usingDevSecret) {
    Logger.warn('JWT_SECRET is not set: using an insecure development secret', 'Bootstrap');
  }
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();

  // Hybrid app: also listen on TCP for payment.status_changed events.
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.TCP,
    options: { host: '0.0.0.0', port: config.tcpPort },
  });

  const doc = new DocumentBuilder()
    .setTitle('FleetLine API')
    .setDescription('Car rental API: dates -> filters -> quote -> pay -> handover inspections')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, doc));

  await app.startAllMicroservices();
  await app.listen(config.httpPort);
  Logger.log(
    `main-api http :${config.httpPort} (docs /docs), tcp :${config.tcpPort}`,
    'Bootstrap',
  );
}

// `node dist/apps/main-api/main seed` runs the idempotent demo seed and exits.
if (process.argv[2] === 'seed') {
  void runSeedCli();
} else {
  void bootstrap();
}
