import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminHandoverController } from './admin-handover.controller';
import { InspectionsController } from './inspections.controller';
import { InspectionsService } from './inspections.service';

@Module({
  imports: [BookingsModule],
  controllers: [InspectionsController, AdminHandoverController],
  providers: [InspectionsService],
})
export class InspectionsModule {}
