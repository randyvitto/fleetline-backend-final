import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { BookingsService } from '../bookings/bookings.service';
import { BookingInspectionsDto, InspectionComparisonDto } from './dto/inspection.dto';
import { InspectionsService } from './inspections.service';

/** The renter's view of the handover records of their own booking. */
@ApiTags('bookings')
@Auth('user')
@Controller('bookings')
export class InspectionsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly inspections: InspectionsService,
  ) {}

  @Get(':id/inspections')
  @ApiOperation({ summary: 'Pickup and return records of your booking, with dated photos' })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  async list(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<BookingInspectionsDto> {
    return this.inspections.forBooking(await this.bookings.findOwned(auth.id, id));
  }

  @Get(':id/inspections/compare')
  @ApiOperation({
    summary: 'Was this scratch already there? Pickup vs return photos per zone',
    description:
      'Every zone of the car outline with the pickup and return photos (`takenAt`) and a status: ' +
      '`pre_existing` (flagged at pickup), `new_damage` (flagged only at return) or `clear`.',
  })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  async compare(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<InspectionComparisonDto> {
    return this.inspections.compare(await this.bookings.findOwned(auth.id, id));
  }
}
