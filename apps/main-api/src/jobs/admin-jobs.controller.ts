import { Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { JobsRunDto } from '../notifications/dto/notification.dto';
import { JobsService } from './jobs.service';

@ApiTags('admin')
@Auth('admin')
@Controller('admin/notifications')
export class AdminJobsController {
  constructor(private readonly jobs: JobsService) {}

  @Post('run')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Run the minute job now (for the expo)',
    description:
      'Expires overdue unpaid bookings, reverts overdue unpaid extensions, then sends payment reminders ' +
      '(expiring within PAYMENT_REMINDER_MINUTES) and return reminders (due within RETURN_REMINDER_HOURS). ' +
      'Never duplicates: at most one notification per booking and type.',
  })
  run(): Promise<JobsRunDto> {
    return this.jobs.run();
  }
}
