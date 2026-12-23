import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PaymentSyncService } from '../bookings/payment-sync/payment-sync.service';
import { JobsRunDto } from '../notifications/dto/notification.dto';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * The minute job: expire unpaid bookings and revert unpaid extensions past
 * their window (each refreshes the payment first; skipped when payment-service
 * is unreachable), then send payment and return reminders. Also triggered by
 * POST /admin/notifications/run for the expo.
 */
@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  private running: Promise<JobsRunDto> | null = null;

  constructor(
    private readonly sync: PaymentSyncService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    try {
      const r = await this.run();
      if (r.expiredBookings || r.revertedExtensions || r.paymentReminders || r.returnReminders) {
        this.logger.log(
          `Expired ${r.expiredBookings} booking(s), reverted ${r.revertedExtensions} extension(s), ` +
            `sent ${r.paymentReminders} payment and ${r.returnReminders} return reminder(s)`,
        );
      }
    } catch (err) {
      this.logger.error(`Minute job failed: ${err.message}`);
    }
  }

  /** Never runs twice at once: a second caller gets the result of the run in progress. */
  run(): Promise<JobsRunDto> {
    this.running ??= this.runOnce().finally(() => (this.running = null));
    return this.running;
  }

  private async runOnce(): Promise<JobsRunDto> {
    const expiredBookings = await this.sync.expireOverdue();
    const revertedExtensions = await this.sync.expireOverdueExtensions();
    const { paymentReminders, returnReminders } = await this.notifications.runReminders();
    return { expiredBookings, revertedExtensions, paymentReminders, returnReminders };
  }
}
