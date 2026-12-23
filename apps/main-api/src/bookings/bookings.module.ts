import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { DriversModule } from '../drivers/drivers.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { ExtensionsService } from './extensions.service';
import { PaymentEventsController } from './payment-sync/payment-events.controller';
import { PaymentSyncService } from './payment-sync/payment-sync.service';

@Module({
  imports: [DocumentsModule, DriversModule, NotificationsModule, PaymentsModule],
  controllers: [BookingsController, PaymentEventsController],
  providers: [BookingsService, ExtensionsService, PaymentSyncService],
  exports: [BookingsService, PaymentSyncService],
})
export class BookingsModule {}
