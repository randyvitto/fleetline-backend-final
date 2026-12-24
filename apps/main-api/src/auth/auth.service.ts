import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Admin } from '../admins/entities/admin.entity';
import { isUniqueViolation } from '../common/db-errors';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AdminMfaService } from './admin-mfa.service';
import { AuthKind, AuthPayload } from './auth.types';
import { Driver } from '../drivers/entities/driver.entity';
import {
  AdminAuthResponseDto,
  AdminMfaChallengeDto,
  DriverAuthResponseDto,
  UserAuthResponseDto,
} from './dto/auth-response.dto';
import { AdminLoginDto, AdminLoginVerifyDto, DriverLoginDto, LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { OAuthAccount } from './entities/oauth-account.entity';
import { decideGoogleLogin } from './google/google-login';
import { GoogleVerifierService } from './google/google-verifier.service';
import { hashPassword, verifyPassword } from './password';

const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
    private readonly google: GoogleVerifierService,
    private readonly adminMfa: AdminMfaService,
    @InjectRepository(Admin) private readonly admins: Repository<Admin>,
    @InjectRepository(Driver) private readonly drivers: Repository<Driver>,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  async register(dto: RegisterDto): Promise<UserAuthResponseDto> {
    if (await this.users.findByEmail(dto.email)) {
      throw new ConflictException('An account with this email already exists');
    }
    const repo = this.dataSource.getRepository(User);
    let user: User;
    try {
      user = await repo.save(
        repo.create({
          name: dto.name,
          email: dto.email,
          password: await hashPassword(dto.password),
          phoneNumber: dto.phoneNumber ?? null,
        }),
      );
    } catch (err) {
      if (isUniqueViolation(err, 'users_email_key')) {
        throw new ConflictException('An account with this email already exists');
      }
      throw err;
    }
    return this.userResponse(user.id, true);
  }

  async login(dto: LoginDto): Promise<UserAuthResponseDto> {
    const user = await this.users.findByEmail(dto.email, true);
    // Same message for unknown email, wrong password and Google-only accounts.
    if (!user || !user.isActive || !(await verifyPassword(dto.password, user.password))) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    return this.userResponse(user.id, false);
  }

  /**
   * Google sign-in: link by (google, sub), else by verified email, else create
   * a user without password or phone.
   */
  async googleLogin(idToken: string): Promise<UserAuthResponseDto> {
    const identity = await this.google.verify(idToken);
    if (!identity.email) throw new BadRequestException('Google account has no email address');
    const email = identity.email.toLowerCase();

    const { userId, created } = await this.dataSource.transaction(async (m) => {
      const linked = await m.findOne(OAuthAccount, { where: { provider: 'google', providerId: identity.sub } });
      const sameEmail = await m
        .createQueryBuilder(User, 'u')
        .where('lower(u.email) = :email', { email })
        .getOne();
      const decision = decideGoogleLogin({
        linkedUserId: linked?.userId ?? null,
        userIdWithSameEmail: sameEmail?.id ?? null,
        emailVerified: identity.emailVerified,
      });

      switch (decision.action) {
        case 'login':
          return { userId: decision.userId, created: false };
        case 'conflict':
          throw new ConflictException(
            'An account with this email already exists. Log in with your password instead.',
          );
        case 'link':
          await m.save(m.create(OAuthAccount, { userId: decision.userId, provider: 'google', providerId: identity.sub, email }));
          this.logger.log(`Linked Google account to user ${decision.userId}`);
          return { userId: decision.userId, created: false };
        case 'create': {
          const user = await m.save(
            m.create(User, {
              name: identity.name?.slice(0, 100) || email.split('@')[0],
              email,
              password: null,
              phoneNumber: null,
            }),
          );
          await m.save(m.create(OAuthAccount, { userId: user.id, provider: 'google', providerId: identity.sub, email }));
          this.logger.log(`Created user ${user.id} from Google sign-in`);
          return { userId: user.id, created: true };
        }
      }
    });

    const active = await this.dataSource.getRepository(User).findOne({ where: { id: userId } });
    if (!active?.isActive) throw new UnauthorizedException('Account not found or disabled');
    return this.userResponse(userId, created);
  }

  /** Step 1 of the admin login: checks the password and emails a sign-in code. */
  async adminLogin(dto: AdminLoginDto): Promise<AdminMfaChallengeDto> {
    const admin = await this.admins
      .createQueryBuilder('a')
      .addSelect('a.password')
      .where('lower(a.username) = :username', { username: dto.username })
      .getOne();
    if (!admin || !admin.isActive || !(await verifyPassword(dto.password, admin.password))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    // Password alone is not enough for an admin (T-02): no token until the emailed code is verified.
    return this.adminMfa.start(admin);
  }

  /** Step 2 of the admin login: the emailed code turns the challenge into a token. */
  async adminLoginVerify(dto: AdminLoginVerifyDto): Promise<AdminAuthResponseDto> {
    const adminId = await this.adminMfa.verify(dto.challengeId, dto.code);
    const admin = await this.admins.findOneOrFail({ where: { id: adminId } });
    return {
      ...(await this.token(admin.id, 'admin')),
      admin: { id: admin.id, username: admin.username, name: admin.name, role: admin.role },
    };
  }

  /** Company driver: username + password set by an admin. Drivers without credentials cannot log in. */
  async driverLogin(dto: DriverLoginDto): Promise<DriverAuthResponseDto> {
    const driver = await this.drivers
      .createQueryBuilder('d')
      .addSelect('d.password')
      .where('lower(d.username) = :username', { username: dto.username })
      .getOne();
    if (!driver || !driver.isActive || !driver.username || !(await verifyPassword(dto.password, driver.password))) {
      throw new UnauthorizedException('Invalid username or password');
    }
    return {
      ...(await this.token(driver.id, 'driver')),
      driver: { id: driver.id, username: driver.username, name: driver.name, status: driver.status },
    };
  }

  private async userResponse(userId: number, isNewUser: boolean): Promise<UserAuthResponseDto> {
    return { ...(await this.token(userId, 'user')), user: await this.users.getProfile(userId), isNewUser };
  }

  private async token(sub: number, kind: AuthKind) {
    const payload: AuthPayload = { sub, kind };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer' as const,
      expiresIn: this.config.jwt.expiresIn,
    };
  }
}
