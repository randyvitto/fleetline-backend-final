import { Controller, Logger } from '@nestjs/common';
import { EventPattern, Payload } from '@nestjs/microservices';
import { ApiExcludeController } from '@nestjs/swagger';
import { PaymentEvents, type PaymentStatusChangedEvent } from '@app/shared';
import { PaymentSyncService } from './payment-sync.service';

/** TCP only: payment-service -> main-api events. Not an HTTP route. */
@ApiExcludeController()
@Controller()
export class PaymentEventsController {
  private readonly logger = new Logger(PaymentEventsController.name);

  constructor(private readonly sync: PaymentSyncService) {}

  @EventPattern(PaymentEvents.STATUS_CHANGED)
  async onStatusChanged(@Payload() event: PaymentStatusChangedEvent): Promise<void> {
    this.logger.log(`${PaymentEvents.STATUS_CHANGED}: ${event.orderId} ${event.previousStatus} -> ${event.status}`);
    try {
      await this.sync.apply(event, 'event');
    } catch (err) {
      // Events have no reply; the refresh path (GET payment, cron) catches up.
      this.logger.error(`Could not apply ${event.orderId} ${event.status}: ${err.message}`);
    }
  }
}
