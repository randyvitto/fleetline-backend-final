import { Inject, Controller, Get } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PAYMENT_CONFIG, PaymentConfig } from './config/payment.config';

@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(PAYMENT_CONFIG) private readonly config: PaymentConfig,
  ) {}

  @Get()
  async check() {
    await this.dataSource.query('SELECT 1');
    return {
      status: 'ok',
      service: 'payment-service',
      midtrans: this.config.midtrans.mock ? 'mock' : this.config.midtrans.isProduction ? 'production' : 'sandbox',
      time: new Date().toISOString(),
    };
  }
}
