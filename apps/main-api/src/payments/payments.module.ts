import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { PAYMENT_SERVICE } from '@app/shared';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { PaymentClient } from './payment-client.service';

@Module({
  imports: [
    ClientsModule.registerAsync([
      {
        name: PAYMENT_SERVICE,
        inject: [MAIN_CONFIG],
        useFactory: (config: MainConfig) => ({
          transport: Transport.TCP,
          options: { host: config.paymentTcpHost, port: config.paymentTcpPort },
        }),
      },
    ]),
  ],
  providers: [PaymentClient],
  exports: [PaymentClient],
})
export class PaymentsModule {}
