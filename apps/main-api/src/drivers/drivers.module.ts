import { Module } from '@nestjs/common';
import { DocumentsModule } from '../documents/documents.module';
import { AdminDriversController } from './admin-drivers.controller';
import { AdminDriversService } from './admin-drivers.service';
import { DriverAppController } from './driver-app.controller';
import { DriverAppService } from './driver-app.service';
import { DriversService } from './drivers.service';

@Module({
  imports: [DocumentsModule],
  controllers: [AdminDriversController, DriverAppController],
  providers: [DriversService, AdminDriversService, DriverAppService],
  exports: [DriversService],
})
export class DriversModule {}
