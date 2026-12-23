import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { OAuthAccount } from '../auth/entities/oauth-account.entity';
import { hashPassword } from '../auth/password';
import { Booking } from '../bookings/entities/booking.entity';
import { isUniqueViolation } from '../common/db-errors';
import { ACTIVE_BOOKING_STATUSES } from '../common/enums';
import { DocumentsService } from '../documents/documents.service';
import { DrivingLicense } from '../documents/entities/driving-license.entity';
import { IdentityDocument } from '../documents/entities/identity-document.entity';
import {
  AdminCreateUserDto,
  AdminUpdateUserDto,
  AdminUserDetailDto,
  AdminUserDto,
  AdminUserListDto,
  AdminUserListQueryDto,
} from './dto/admin-user.dto';
import { User } from './entities/user.entity';

const EMAIL_TAKEN = 'An account with this email already exists';

/** Customer accounts managed by an admin. Deleting is a soft delete. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly documents: DocumentsService,
  ) {}

  async list(query: AdminUserListQueryDto): Promise<AdminUserListDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const qb = this.dataSource.getRepository(User).createQueryBuilder('u').addSelect('u.password');
    if (query.search) {
      qb.andWhere('(u.name ILIKE :q OR u.email ILIKE :q OR u.phoneNumber ILIKE :q)', {
        q: `%${query.search.replace(/[\\%_]/g, '\\$&')}%`,
      });
    }
    if (query.isActive !== undefined) qb.andWhere('u.isActive = :isActive', { isActive: query.isActive });
    const [users, total] = await qb
      .orderBy('u.createdAt', 'DESC')
      .addOrderBy('u.id', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    const linked = await this.googleLinked(users.map((u) => u.id));
    return { items: users.map((u) => toAdminUserDto(u, linked.has(u.id))), total, page, limit };
  }

  async detail(id: number): Promise<AdminUserDetailDto> {
    const user = await this.find(id);
    const [linked, identityDocuments, drivingLicense, total, active] = await Promise.all([
      this.googleLinked([id]),
      this.documents.listIdentityDocuments(id),
      this.documents.getDrivingLicense(id),
      this.dataSource.getRepository(Booking).count({ where: { userId: id } }),
      this.activeBookings(id),
    ]);
    return {
      ...toAdminUserDto(user, linked.has(id)),
      identityDocuments,
      drivingLicense,
      bookings: { total, active },
    };
  }

  async create(dto: AdminCreateUserDto): Promise<AdminUserDetailDto> {
    const repo = this.dataSource.getRepository(User);
    const user = await this.saveUnique(async () =>
      repo.save(
        repo.create({
          name: dto.name,
          email: dto.email,
          password: await hashPassword(dto.password),
          phoneNumber: dto.phoneNumber ?? null,
        }),
      ),
    );
    return this.detail(user.id);
  }

  async update(id: number, dto: AdminUpdateUserDto): Promise<AdminUserDetailDto> {
    await this.find(id);
    const changes: Partial<User> = {};
    if (dto.name !== undefined) changes.name = dto.name;
    if (dto.email !== undefined) changes.email = dto.email;
    if (dto.phoneNumber !== undefined) changes.phoneNumber = dto.phoneNumber;
    if (dto.isActive !== undefined) changes.isActive = dto.isActive;
    if (dto.password !== undefined) {
      changes.password = await hashPassword(dto.password);
      changes.passwordChangedAt = new Date(); // logs the user out everywhere
    }
    if (Object.keys(changes).length) {
      await this.saveUnique(() => this.dataSource.getRepository(User).update({ id }, changes));
    }
    return this.detail(id);
  }

  /**
   * Soft delete: bookings keep pointing at the user for the records, the
   * email becomes free again and the Google link is removed (so that Google
   * account can sign up afresh). Identity documents and licences are removed
   * for good (their numbers are unique, and ID photos should not linger).
   * Refused while the user has an active booking.
   */
  async remove(id: number): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const user = await m.findOne(User, { where: { id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException('User not found');
      const active = await m.count(Booking, { where: { userId: id, status: In([...ACTIVE_BOOKING_STATUSES]) } });
      if (active > 0) {
        throw new ConflictException({
          statusCode: 409,
          error: 'Conflict',
          reason: 'user_has_active_bookings',
          message: `This user has ${active} active booking(s). Cancel or complete them first, or disable the account instead.`,
          activeBookings: active,
        });
      }
      await m.delete(OAuthAccount, { userId: id });
      await m.delete(IdentityDocument, { userId: id });
      await m.delete(DrivingLicense, { userId: id });
      await m.update(User, { id }, { isActive: false });
      await m.softDelete(User, { id });
    });
  }

  private async find(id: number): Promise<User> {
    const user = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('u')
      .addSelect('u.password')
      .where('u.id = :id', { id })
      .getOne();
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private activeBookings(userId: number): Promise<number> {
    return this.dataSource
      .getRepository(Booking)
      .count({ where: { userId, status: In([...ACTIVE_BOOKING_STATUSES]) } });
  }

  private async googleLinked(userIds: number[]): Promise<Set<number>> {
    if (!userIds.length) return new Set();
    const rows = await this.dataSource
      .getRepository(OAuthAccount)
      .find({ where: { userId: In(userIds), provider: 'google' }, select: { userId: true } });
    return new Set(rows.map((r) => r.userId));
  }

  /** Maps the case-insensitive unique index on email to 409. */
  private async saveUnique<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (err) {
      if (isUniqueViolation(err, 'users_email_key')) throw new ConflictException(EMAIL_TAKEN);
      throw err;
    }
  }
}

/** Never includes the password hash: only whether one is set. */
function toAdminUserDto(u: User, googleLinked: boolean): AdminUserDto {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phoneNumber: u.phoneNumber,
    hasPassword: u.password !== null,
    googleLinked,
    isActive: u.isActive,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
  };
}
