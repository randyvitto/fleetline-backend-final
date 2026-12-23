import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OAuthAccount } from '../auth/entities/oauth-account.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserProfileDto } from './dto/user-profile.dto';
import { User } from './entities/user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(OAuthAccount) private readonly oauthAccounts: Repository<OAuthAccount>,
  ) {}

  /** Email lookup is case-insensitive (matches the lower(email) unique index). */
  findByEmail(email: string, withPassword = false): Promise<User | null> {
    const qb = this.users.createQueryBuilder('u').where('lower(u.email) = lower(:email)', { email });
    if (withPassword) qb.addSelect('u.password');
    return qb.getOne();
  }

  async getProfile(userId: number): Promise<UserProfileDto> {
    const user = await this.users
      .createQueryBuilder('u')
      .addSelect('u.password')
      .where('u.id = :userId', { userId })
      .getOne();
    if (!user) throw new NotFoundException('User not found');
    const googleLinked = await this.oauthAccounts.exists({ where: { userId, provider: 'google' } });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      phoneNumber: user.phoneNumber,
      hasPassword: user.password !== null,
      googleLinked,
      createdAt: user.createdAt,
    };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto): Promise<UserProfileDto> {
    const changes: Partial<User> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.phoneNumber !== undefined) changes.phoneNumber = dto.phoneNumber;
    if (Object.keys(changes).length) await this.users.update({ id: userId }, changes);
    return this.getProfile(userId);
  }
}
