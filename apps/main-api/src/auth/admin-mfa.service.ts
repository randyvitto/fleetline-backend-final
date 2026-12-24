import { randomUUID } from 'node:crypto';
import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, IsNull, LessThan, MoreThan } from 'typeorm';
import { Admin } from '../admins/entities/admin.entity';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { MailService } from '../mail/mail.service';
import { adminCodeEmail, hashAdminCode, maskEmail, sameHash } from './admin-mfa';
import { AdminMfaChallengeDto } from './dto/auth-response.dto';
import { AdminLoginChallenge } from './entities/admin-login-challenge.entity';
import { MAX_CODE_ATTEMPTS, newResetCode } from './password-reset';

const INVALID = 'Invalid or expired sign-in code. Log in again to get a new one.';

/**
 * Second factor for admin logins (T-02: a stolen admin password alone is not
 * enough). After the password is accepted, a single-use 6-digit code is
 * emailed; only its hash is stored, it expires after ADMIN_MFA_MINUTES and
 * closes after MAX_CODE_ATTEMPTS wrong guesses.
 */
@Injectable()
export class AdminMfaService {
  private readonly logger = new Logger(AdminMfaService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly mail: MailService,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  /** Call only after the admin's password has been verified. */
  async start(admin: Admin): Promise<AdminMfaChallengeDto> {
    if (!admin.email) {
      this.logger.warn(`Admin ${admin.id} has no email: sign-in refused (second factor required)`);
      throw new ForbiddenException(
        'This admin account has no email address for the sign-in code. Contact the system administrator.',
      );
    }

    const id = randomUUID();
    const code = newResetCode();
    const { minutes } = this.config.adminMfa;
    await this.dataSource.transaction(async (m) => {
      // Only the newest challenge works.
      await m.update(AdminLoginChallenge, { adminId: admin.id, usedAt: IsNull() }, { usedAt: new Date() });
      await m.insert(AdminLoginChallenge, {
        id,
        adminId: admin.id,
        codeHash: hashAdminCode(id, code),
        expiresAt: new Date(Date.now() + minutes * 60_000),
      });
    });

    const sent = await this.mail.send({ to: admin.email, name: admin.name, ...adminCodeEmail(admin.name, code, minutes) });
    this.logger.log(`Admin ${admin.id} password accepted, sign-in code ${sent ? 'emailed' : 'not emailed'}`);
    if (!sent) {
      if (this.config.isProduction) {
        throw new ServiceUnavailableException('Could not send the sign-in code. Try again later.');
      }
      // Dev / offline demo only: without mail the code is otherwise unreachable.
      this.logger.warn(`Admin sign-in code for admin ${admin.id} (dev only, mail not sent): ${code}`);
    }
    return { mfaRequired: true, challengeId: id, sentTo: maskEmail(admin.email), expiresInMinutes: minutes };
  }

  /** Returns the admin id when the code is right; otherwise counts the guess and throws 401. */
  async verify(challengeId: string, code: string): Promise<number> {
    // A wrong guess must be counted even though the request fails: decide inside,
    // let the transaction commit, then throw.
    const adminId = await this.dataSource.transaction(async (m): Promise<number | null> => {
      const now = new Date();
      const challenge = await m.findOne(AdminLoginChallenge, {
        where: { id: challengeId, usedAt: IsNull(), expiresAt: MoreThan(now) },
        lock: { mode: 'pessimistic_write' },
      });
      if (!challenge) return null;

      if (!sameHash(challenge.codeHash, hashAdminCode(challenge.id, code))) {
        const attempts = challenge.attempts + 1;
        const closed = attempts >= MAX_CODE_ATTEMPTS;
        await m.update(AdminLoginChallenge, { id: challenge.id }, { attempts, ...(closed ? { usedAt: now } : {}) });
        this.logger.warn(
          `Wrong sign-in code for admin ${challenge.adminId} (${attempts}/${MAX_CODE_ATTEMPTS}${closed ? ', challenge closed' : ''})`,
        );
        return null;
      }

      await m.update(AdminLoginChallenge, { id: challenge.id }, { usedAt: now });
      const admin = await m.findOne(Admin, { where: { id: challenge.adminId }, select: { id: true, isActive: true } });
      return admin?.isActive ? admin.id : null;
    });
    if (adminId === null) throw new UnauthorizedException(INVALID);
    this.logger.log(`Admin ${adminId} signed in (password + emailed code)`);
    return adminId;
  }

  /** Housekeeping: drop challenges that expired more than a day ago. */
  @Cron(CronExpression.EVERY_HOUR)
  async cleanup(): Promise<void> {
    try {
      const { affected } = await this.dataSource
        .getRepository(AdminLoginChallenge)
        .delete({ expiresAt: LessThan(new Date(Date.now() - 24 * 3600_000)) });
      if (affected) this.logger.log(`Removed ${affected} old admin sign-in challenge(s)`);
    } catch (err) {
      this.logger.error(`Admin sign-in challenge cleanup failed: ${(err as Error).message}`);
    }
  }
}
