import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PaymentsService } from './payments.service';

@Injectable()
export class PaymentsCron {
  private readonly logger = new Logger(PaymentsCron.name);
  private running = false;

  constructor(private readonly payments: PaymentsService) {}

  /** Every minute: final refresh, then expire overdue pending payments. */
  @Cron(CronExpression.EVERY_MINUTE)
  async expireOverdue(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const n = await this.payments.expireOverdue();
      if (n > 0) this.logger.log(`Processed ${n} overdue pending payment(s)`);
    } catch (err) {
      this.logger.error(`Expiry cron failed: ${err.message}`);
    } finally {
      this.running = false;
    }
  }
}
