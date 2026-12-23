import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, UploadedFile } from '@nestjs/common';
import { ApiConflictResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { PhotoUpload } from '../storage/photo-upload.decorator';
import { CarsService } from './cars.service';
import { CarDto } from './dto/car.dto';
import { CreateCarDto, UpdateCarDto } from './dto/save-car.dto';

@ApiTags('admin')
@Auth('admin')
@Controller('admin/cars')
export class AdminCarsController {
  constructor(private readonly cars: CarsService) {}

  @Get()
  @ApiOperation({ summary: 'All cars including inactive ones' })
  list(): Promise<CarDto[]> {
    return this.cars.adminList();
  }

  @Post()
  @PhotoUpload(CreateCarDto)
  @ApiOperation({ summary: 'Add a car (JSON or multipart with optional `photo`)' })
  @ApiConflictResponse({ description: 'License plate already exists' })
  create(@Body() dto: CreateCarDto, @UploadedFile() photo: Express.Multer.File | undefined): Promise<CarDto> {
    return this.cars.create(dto, photo);
  }

  @Patch(':id')
  @PhotoUpload(UpdateCarDto)
  @ApiOperation({ summary: 'Update a car; isActive=false hides it from customers' })
  @ApiConflictResponse({ description: 'License plate already exists' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCarDto,
    @UploadedFile() photo: Express.Multer.File | undefined,
  ): Promise<CarDto> {
    return this.cars.update(id, dto, photo);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete a car (soft delete)',
    description:
      'Past bookings keep showing it and the plate can be registered again. ' +
      'Refused while the car has a pending, confirmed or ongoing booking: hide it (isActive=false) instead.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiConflictResponse({ description: '`reason: car_has_active_bookings` (+ `activeBookings`)' })
  @ApiNotFoundResponse({ description: 'Unknown or already deleted car' })
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.cars.remove(id);
  }
}
