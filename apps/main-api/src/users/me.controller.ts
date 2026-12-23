import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthContext } from '../auth/auth.types';
import { Auth } from '../auth/decorators/auth.decorator';
import { CurrentAuth } from '../auth/decorators/current-auth.decorator';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserProfileDto } from './dto/user-profile.dto';
import { UsersService } from './users.service';

@ApiTags('me')
@Auth('user')
@Controller('me')
export class MeController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'The signed-in customer' })
  get(@CurrentAuth() auth: AuthContext): Promise<UserProfileDto> {
    return this.users.getProfile(auth.id);
  }

  @Patch()
  @ApiOperation({ summary: 'Update name and/or phone number' })
  update(@CurrentAuth() auth: AuthContext, @Body() dto: UpdateProfileDto): Promise<UserProfileDto> {
    return this.users.updateProfile(auth.id, dto);
  }
}
