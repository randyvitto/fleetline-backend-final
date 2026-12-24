import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { CarsModule } from './cars/cars.module';
import { throttlerOptions } from './common/rate-limit';
import { MAIN_CONFIG } from './config/app.config';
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
    // Per-IP rate limiting on every HTTP route (T-04, T-06); stricter on auth routes (T-02).
    ThrottlerModule.forRootAsync({ inject: [MAIN_CONFIG], useFactory: throttlerOptions }),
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
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
