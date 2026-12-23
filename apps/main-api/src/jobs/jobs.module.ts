import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminJobsController } from './admin-jobs.controller';
import { JobsService } from './jobs.service';

@Module({
  imports: [BookingsModule, NotificationsModule],
  controllers: [AdminJobsController],
  providers: [JobsService],
})
export class JobsModule {}
