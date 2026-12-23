import { Controller, Get, HttpCode, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiNotFoundResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { NotificationDto, NotificationListQueryDto } from './dto/notification.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@Auth('user')
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'Your notifications, newest first (optional ?unread=true)',
    description: 'Types: payment_reminder, payment_expired, booking_confirmed, return_reminder.',
  })
  list(@CurrentAuth() auth: AuthContext, @Query() query: NotificationListQueryDto): Promise<NotificationDto[]> {
    return this.notifications.list(auth.id, query.unread ?? false);
  }

  @Post(':id/read')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mark one notification as read' })
  @ApiNotFoundResponse({ description: 'Not found or not yours' })
  read(@CurrentAuth() auth: AuthContext, @Param('id', ParseIntPipe) id: number): Promise<NotificationDto> {
    return this.notifications.markRead(auth.id, id);
  }
}
