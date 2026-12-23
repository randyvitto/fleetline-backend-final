import { Module } from '@nestjs/common';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { dbConnectionEnv, MAIN_API_SERVICE, SnakeNamingStrategy } from '@app/shared';
import { PAYMENT_CONFIG, paymentConfig } from './config/payment.config';
import { InitPayments1764806400000 } from './database/migrations/1764806400000-InitPayments';
import { HealthController } from './health.controller';
import { MidtransClient } from './midtrans/midtrans.client';
import { MockController } from './mock/mock.controller';
import { Payment } from './payments/payment.entity';
import { PaymentsCron } from './payments/payments.cron';
import { PaymentsHttpController } from './payments/payments.http.controller';
import { PaymentsRpcController } from './payments/payments.rpc.controller';
import { PaymentsService } from './payments/payments.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forRootAsync({
      useFactory: () => ({
        type: 'postgres',
        ...dbConnectionEnv(),
        database: paymentConfig().dbName,
        // Registered explicitly (no globs): the app is bundled by webpack.
        entities: [Payment],
        migrations: [InitPayments1764806400000],
        migrationsRun: true,
        synchronize: false,
        namingStrategy: new SnakeNamingStrategy(),
      }),
    }),
    TypeOrmModule.forFeature([Payment]),
    ClientsModule.registerAsync([
      {
        name: MAIN_API_SERVICE,
        useFactory: () => {
          const c = paymentConfig();
          return { transport: Transport.TCP, options: { host: c.mainTcpHost, port: c.mainTcpPort } };
        },
      },
    ]),
  ],
  controllers: [HealthController, PaymentsRpcController, PaymentsHttpController, MockController],
  providers: [
    { provide: PAYMENT_CONFIG, useFactory: paymentConfig },
    MidtransClient,
    PaymentsService,
    PaymentsCron,
  ],
})
export class AppModule {}
