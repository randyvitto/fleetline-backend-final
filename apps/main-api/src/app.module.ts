import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { CarsModule } from './cars/cars.module';
import { DriversModule } from './drivers/drivers.module';
import { ConfigModule } from './config/config.module';
import { databaseOptions } from './database/database.config';
import { DocumentsModule } from './documents/documents.module';
import { HealthController } from './health.controller';
import { InspectionsModule } from './inspections/inspections.module';
import { JobsModule } from './jobs/jobs.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StorageModule } from './storage/storage.module';
import { TrackingModule } from './tracking/tracking.module';
import { AdminUsersModule } from './users/admin-users.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forRootAsync({ useFactory: databaseOptions }),
    ScheduleModule.forRoot(),
    StorageModule,
    MailModule,
    AuthModule,
    UsersModule,
    AdminUsersModule,
    DocumentsModule,
    DriversModule,
    CarsModule,
    BookingsModule,
    InspectionsModule,
    NotificationsModule,
    JobsModule,
    TrackingModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
