import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../auth/decorators/auth.decorator';
import { AdminUsersService } from './admin-users.service';
import {
  AdminCreateUserDto,
  AdminUpdateUserDto,
  AdminUserDetailDto,
  AdminUserListDto,
  AdminUserListQueryDto,
} from './dto/admin-user.dto';

@ApiTags('admin')
@Auth('admin')
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @ApiOperation({ summary: 'Customer accounts, newest first, with search and paging' })
  list(@Query() query: AdminUserListQueryDto): Promise<AdminUserListDto> {
    return this.users.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'One customer with documents and booking counts' })
  @ApiNotFoundResponse({ description: 'Unknown or deleted user' })
  detail(@Param('id', ParseIntPipe) id: number): Promise<AdminUserDetailDto> {
    return this.users.detail(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a customer account (email + password)' })
  @ApiConflictResponse({ description: 'Email already registered' })
  create(@Body() dto: AdminCreateUserDto): Promise<AdminUserDetailDto> {
    return this.users.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit name, email or phone, disable/enable (isActive) or set a new password' })
  @ApiConflictResponse({ description: 'Email already registered' })
  @ApiNotFoundResponse({ description: 'Unknown or deleted user' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: AdminUpdateUserDto): Promise<AdminUserDetailDto> {
    return this.users.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({
    summary: 'Delete a customer (soft delete)',
    description:
      'Past bookings stay on record. The email can be registered again. ' +
      'Refused while the user has a pending, confirmed or ongoing booking: disable the account (isActive=false) instead.',
  })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiConflictResponse({ description: '`reason: user_has_active_bookings` (+ `activeBookings`)' })
  @ApiNotFoundResponse({ description: 'Unknown or already deleted user' })
  remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    return this.users.remove(id);
  }
}
