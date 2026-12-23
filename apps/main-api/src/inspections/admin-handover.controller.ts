import { Body, Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query, UploadedFile } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { BookingsService } from '../bookings/bookings.service';
import { AdminBookingDto, AdminBookingListQueryDto } from '../bookings/dto/booking.dto';
import { INSPECTION_TYPES, InspectionType } from '../common/enums';
import { PhotoUpload } from '../storage/photo-upload.decorator';
import {
  AddMarkDto,
  BookingInspectionsDto,
  CompleteReturnDto,
  InspectionComparisonDto,
  InspectionDto,
  InspectionNotesDto,
  MarkDto,
} from './dto/inspection.dto';
import { InspectionsService } from './inspections.service';
import { ParseInspectionTypePipe } from './parse-inspection-type.pipe';

@ApiTags('admin')
@Auth('admin')
@Controller('admin')
export class AdminHandoverController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly inspections: InspectionsService,
  ) {}

  @Get('bookings')
  @ApiOperation({ summary: 'Bookings of all customers, by start date (optional ?status=, ?bookingCode=)' })
  list(@Query() query: AdminBookingListQueryDto): Promise<AdminBookingDto[]> {
    return this.bookings.adminList(query);
  }

  @Get('bookings/:id')
  @ApiOperation({ summary: 'One booking with its customer' })
  @ApiNotFoundResponse({ description: 'Unknown booking' })
  detail(@Param('id', ParseIntPipe) id: number): Promise<AdminBookingDto> {
    return this.bookings.adminDetail(id);
  }

  @Post('bookings/:id/inspections/:type')
  @ApiParam({ name: 'type', enum: INSPECTION_TYPES })
  @ApiOperation({
    summary: 'Handover step 1: start the pickup or return inspection',
    description:
      'pickup needs a `confirmed` booking, return an `in_progress` one. Idempotent: returns the open inspection ' +
      'if it was already started. Then add photos with POST /admin/inspections/:id/marks.',
  })
  @ApiConflictResponse({ description: 'Wrong booking status, or that inspection is already completed' })
  @ApiNotFoundResponse({ description: 'Unknown booking' })
  start(
    @CurrentAuth() auth: AuthContext,
    @Param('id', ParseIntPipe) id: number,
    @Param('type', ParseInspectionTypePipe) type: InspectionType,
    @Body() dto: InspectionNotesDto,
  ): Promise<InspectionDto> {
    return this.inspections.start(auth.id, id, type, dto.notes);
  }

  @Post('inspections/:id/marks')
  @PhotoUpload(AddMarkDto)
  @ApiOperation({
    summary: 'Handover step 2: add a dated photo of one zone (multipart, `photo` required)',
    description:
      'The zone tapped on the car outline. hasDamage=true needs damageType. The server time of the upload ' +
      '(`takenAt`) is the dated proof. Add as many as needed, also several per zone.',
  })
  @ApiConflictResponse({ description: 'Inspection already completed, or booking in the wrong status' })
  @ApiNotFoundResponse({ description: 'Unknown inspection' })
  addMark(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddMarkDto,
    @UploadedFile() photo: Express.Multer.File | undefined,
  ): Promise<MarkDto> {
    return this.inspections.addMark(id, dto, photo);
  }

  @Post('bookings/:id/pickup')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Handover step 3 (pickup): complete it, the rental starts',
    description: 'confirmed -> in_progress, sets pickedUpAt, the driver (if any) goes on_trip. Needs at least one photo.',
  })
  @ApiConflictResponse({ description: 'Not confirmed, no pickup inspection, no photos, or already completed' })
  async pickup(@Param('id', ParseIntPipe) id: number, @Body() dto: InspectionNotesDto): Promise<AdminBookingDto> {
    await this.inspections.completePickup(id, dto.notes);
    return this.bookings.adminDetail(id);
  }

  @Post('bookings/:id/return')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Handover step 3 (return): complete it with the deposit decision',
    description:
      'Open GET /admin/bookings/:id/inspections/compare first. in_progress -> completed, sets returnedAt and ' +
      'depositStatus refunded|withheld (recorded only, refunds are not automated), the driver becomes available.',
  })
  @ApiConflictResponse({
    description: 'Not in_progress, no return inspection, no photos, already completed, or an unpaid extension',
  })
  async return(@Param('id', ParseIntPipe) id: number, @Body() dto: CompleteReturnDto): Promise<AdminBookingDto> {
    await this.inspections.completeReturn(id, dto);
    return this.bookings.adminDetail(id);
  }

  @Get('bookings/:id/inspections')
  @ApiOperation({ summary: 'Pickup and return inspections with their photos' })
  async inspectionsOf(@Param('id', ParseIntPipe) id: number): Promise<BookingInspectionsDto> {
    return this.inspections.forBooking(await this.bookings.adminDetail(id));
  }

  @Get('bookings/:id/inspections/compare')
  @ApiOperation({ summary: 'Pickup vs return per zone: pre_existing, new_damage or clear' })
  async compare(@Param('id', ParseIntPipe) id: number): Promise<InspectionComparisonDto> {
    return this.inspections.compare(await this.bookings.adminDetail(id));
  }
}
