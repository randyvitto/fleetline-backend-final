import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { TrackingDto, TrackingListDto } from './dto/tracking.dto';
import { TrackingService } from './tracking.service';

@ApiTags('admin')
@Auth('admin')
@Controller('admin/tracking')
export class AdminTrackingController {
  constructor(private readonly tracking: TrackingService) {}

  @Get()
  @ApiOperation({
    summary: 'Simulated positions of all rentals in progress (demo data, no GPS)',
    description: 'Every booking in_progress is listed. Each car loops one of several hard-coded Jakarta routes (picked per booking, stable) about every 120 s from its pickup time; `route` is that loop. Poll every few seconds.',
  })
  list(): Promise<TrackingListDto> {
    return this.tracking.list();
  }

  @Get(':bookingId')
  @ApiOperation({ summary: 'Simulated position of one rental; frozen at returnedAt once completed (active=false)' })
  @ApiNotFoundResponse({ description: 'Unknown booking' })
  @ApiConflictResponse({ description: 'Not picked up yet' })
  one(@Param('bookingId', ParseIntPipe) bookingId: number): Promise<TrackingDto> {
    return this.tracking.one(bookingId);
  }
}
