import '@app/shared/config/load-env';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { paymentConfig } from './config/payment.config';

async function bootstrap() {
  const config = paymentConfig();
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  // Hybrid: TCP for main-api requests, HTTP only for webhook, health and mock pages.
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.TCP,
    options: { host: '0.0.0.0', port: config.tcpPort },
  });

  await app.startAllMicroservices();
  await app.listen(config.httpPort);

  const mode = config.midtrans.mock ? 'MOCK' : config.midtrans.isProduction ? 'production' : 'sandbox';
  Logger.log(`payment-service http :${config.httpPort}, tcp :${config.tcpPort}, Midtrans ${mode}`, 'Bootstrap');
  if (!config.midtrans.mock && !config.midtrans.serverKey) {
    Logger.warn('MIDTRANS_SERVER_KEY is empty: Snap calls will fail. Set it or MIDTRANS_MOCK=true.', 'Bootstrap');
  }
}

void bootstrap();
