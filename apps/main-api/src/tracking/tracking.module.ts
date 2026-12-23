import { Module } from '@nestjs/common';
import { AdminTrackingController } from './admin-tracking.controller';
import { TrackingService } from './tracking.service';

@Module({
  controllers: [AdminTrackingController],
  providers: [TrackingService],
})
export class TrackingModule {}
