import { Body, Controller, Get, Param, ParseIntPipe, Patch, Query } from '@nestjs/common';
import { ApiConflictResponse, ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { DriverAppService } from './driver-app.service';
import {
  DriverBookingDetailDto,
  DriverScheduleDto,
  DriverScheduleQueryDto,
  UpdateMyDriverStatusDto,
} from './dto/driver-app.dto';
import { DriverDto } from './dto/driver.dto';

@ApiTags('driver')
@Auth('driver')
@Controller('driver')
export class DriverAppController {
  constructor(private readonly driverApp: DriverAppService) {}

  @Get('me')
  @ApiOperation({ summary: 'My driver profile, status and licence' })
  me(@CurrentAuth() auth: AuthContext): Promise<DriverDto> {
    return this.driverApp.me(auth.id);
  }

  @Patch('me/status')
  @ApiOperation({
    summary: 'Set myself available or off duty',
    description:
      'off_duty: not assigned to new bookings. Bookings already assigned stay assigned (tell the operator). ' +
      'While on a trip the status is managed by pickup/return.',
  })
  @ApiConflictResponse({ description: '`reason: driver_on_trip`' })
  setStatus(@CurrentAuth() auth: AuthContext, @Body() dto: UpdateMyDriverStatusDto): Promise<DriverDto> {
    return this.driverApp.setStatus(auth.id, dto);
  }

  @Get('schedule')
  @ApiOperation({
    summary: 'My bookings for a day or a week (Monday-Sunday), app timezone',
    description: 'Only paid bookings (confirmed, in_progress, completed). A trip spanning several days appears once.',
  })
  schedule(@CurrentAuth() auth: AuthContext, @Query() query: DriverScheduleQueryDto): Promise<DriverScheduleDto> {
    return this.driverApp.schedule(auth.id, query);
  }

  @Get('bookings/:id')
  @ApiOperation({ summary: 'One of my bookings: car, times, customer name and phone (no prices)' })
  @ApiNotFoundResponse({ description: 'Not found or not assigned to me' })
  booking(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<DriverBookingDetailDto> {
    return this.driverApp.booking(auth.id, id);
  }
}
