import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DriversModule } from '../drivers/drivers.module';
import { AdminCarsController } from './admin-cars.controller';
import { CarsController } from './cars.controller';
import { CarsService } from './cars.service';
import { Car } from './entities/car.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Car]), DriversModule],
  controllers: [CarsController, AdminCarsController],
  providers: [CarsService],
  exports: [CarsService],
})
export class CarsModule {}
