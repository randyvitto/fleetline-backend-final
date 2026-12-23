import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, UploadedFile } from '@nestjs/common';
import { ApiConflictResponse, ApiNoContentResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { DocumentsService } from '../documents/documents.service';
import { CreateDrivingLicenseDto } from '../documents/dto/driving-license.dto';
import { PhotoUpload } from '../storage/photo-upload.decorator';
import { AdminDriversService } from './admin-drivers.service';
import { CreateDriverDto, DriverDto, UpdateDriverDto } from './dto/driver.dto';

@ApiTags('admin')
@Auth('admin')
@Controller('admin/drivers')
export class AdminDriversController {
  constructor(
    private readonly drivers: AdminDriversService,
    private readonly documents: DocumentsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'All company drivers with their active licence' })
  list(): Promise<DriverDto[]> {
    return this.drivers.list();
  }

  @Post()
  @PhotoUpload(CreateDriverDto)
  @ApiOperation({ summary: 'Add a company driver with app login (multipart, optional `photo`). Then add the licence.' })
  @ApiConflictResponse({ description: 'Username already taken' })
  create(@Body() dto: CreateDriverDto, @UploadedFile() photo: Express.Multer.File | undefined): Promise<DriverDto> {
    return this.drivers.create(dto, photo);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Set status, retire (isActive=false), change username or reset the password' })
  @ApiConflictResponse({ description: 'Username already taken' })
  @ApiNotFoundResponse({ description: 'Unknown driver' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDriverDto): Promise<DriverDto> {
    return this.drivers.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete a driver (soft delete)',
    description:
      'Past bookings keep showing the driver; the username can be used again and the driver can no longer log in. ' +
      'Refused while the driver has a pending, confirmed or ongoing booking: retire them (isActive=false) instead.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiConflictResponse({ description: '`reason: driver_has_active_bookings` (+ `activeBookings`)' })
  @ApiNotFoundResponse({ description: 'Unknown or already deleted driver' })
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.drivers.remove(id);
  }

  @Post(':id/license')
  @PhotoUpload(CreateDrivingLicenseDto)
  @ApiOperation({ summary: "Upload the driver's licence (multipart, `photo` required); replaces the previous one" })
  @ApiConflictResponse({ description: 'Licence number registered to someone else' })
  @ApiNotFoundResponse({ description: 'Unknown driver' })
  async addLicense(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateDrivingLicenseDto,
    @UploadedFile() photo: Express.Multer.File | undefined,
  ): Promise<DriverDto> {
    await this.drivers.find(id);
    await this.documents.addDriverLicense(id, dto, photo);
    return this.drivers.detail(id);
  }
}
