import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { Repository } from 'typeorm';
import { Admin } from '../admins/entities/admin.entity';
import { Driver } from '../drivers/entities/driver.entity';
import { User } from '../users/entities/user.entity';
import { AuthKind, AuthPayload } from './auth.types';
import { tokenRejectedByPasswordChange } from './password-reset';
import { AUTH_KIND_KEY } from './decorators/auth.decorator';

const FORBIDDEN_MESSAGE: Record<AuthKind, string> = {
  user: 'Customers only',
  admin: 'Admins only',
  driver: 'Drivers only',
};

/**
 * Global guard (APP_GUARD). Does nothing on routes without @Auth. On @Auth
 * routes: verifies the Bearer JWT, checks the token kind, and confirms the
 * account still exists and is active (so a disabled account is locked out
 * before its token expires).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
    @InjectRepository(Driver) private readonly drivers: Repository<Driver>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<AuthKind | undefined>(AUTH_KIND_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || context.getType() !== 'http') return true;

    const request = context.switchToHttp().getRequest<Request>();
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Missing bearer token');
    }

    let payload: AuthPayload;
    try {
      payload = await this.jwt.verifyAsync<AuthPayload>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
    if (payload.kind !== required) {
      throw new ForbiddenException(FORBIDDEN_MESSAGE[required]);
    }

    if (payload.kind === 'user') {
      const user = await this.users.findOne({
        where: { id: payload.sub },
        select: { id: true, isActive: true, passwordChangedAt: true },
      });
      if (!user?.isActive) throw new UnauthorizedException('Account not found or disabled');
      // A password reset logs the customer out everywhere.
      if (tokenRejectedByPasswordChange(payload.iat, user.passwordChangedAt)) {
        throw new UnauthorizedException('Session expired, please log in again');
      }
      request.auth = { id: user.id, kind: 'user' };
    } else if (payload.kind === 'driver') {
      const driver = await this.drivers.findOne({ where: { id: payload.sub }, select: { id: true, isActive: true } });
      if (!driver?.isActive) throw new UnauthorizedException('Account not found or disabled');
      request.auth = { id: driver.id, kind: 'driver' };
    } else {
      const admin = await this.admins.findOne({
        where: { id: payload.sub },
        select: { id: true, isActive: true, role: true },
      });
      if (!admin?.isActive) throw new UnauthorizedException('Account not found or disabled');
      request.auth = { id: admin.id, kind: 'admin', role: admin.role };
    }
    return true;
  }
}
