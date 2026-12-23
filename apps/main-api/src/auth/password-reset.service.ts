import { timingSafeEqual } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource, IsNull, LessThan, MoreThan } from 'typeorm';
import { MAIN_CONFIG, MainConfig } from '../config/app.config';
import { MailService } from '../mail/mail.service';
import { User } from '../users/entities/user.entity';
import { MessageResponseDto } from './dto/password-reset.dto';
import { PasswordResetToken } from './entities/password-reset-token.entity';
import { hashPassword } from './password';
import { MAX_CODE_ATTEMPTS, hashResetCode, newResetCode, resetEmail } from './password-reset';

const REQUESTED = 'If an account exists for this email, a reset code has been sent.';
const INVALID = 'This code is invalid or has expired. Request a new one.';
/** At most one email per user per minute. */
const RESEND_AFTER_MS = 60_000;

/**
 * Customer "forgot password": email a single-use 6-digit code, then set the
 * new password with email + code. Answers never reveal whether an email is
 * registered; a code closes after MAX_CODE_ATTEMPTS wrong guesses.
 */
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly mail: MailService,
    @Inject(MAIN_CONFIG) private readonly config: MainConfig,
  ) {}

  async request(email: string): Promise<MessageResponseDto> {
    const user = await this.findActiveUser(email);
    if (!user) return { message: REQUESTED };

    const tokens = this.dataSource.getRepository(PasswordResetToken);
    const recent = await tokens.exists({
      where: { userId: user.id, usedAt: IsNull(), createdAt: MoreThan(new Date(Date.now() - RESEND_AFTER_MS)) },
    });
    if (recent) {
      this.logger.log(`Reset for user ${user.id} requested again within a minute: not resent`);
      return { message: REQUESTED };
    }

    const code = newResetCode();
    const { minutes } = this.config.passwordReset;
    await this.dataSource.transaction(async (m) => {
      // Only the newest code works.
      await m.update(PasswordResetToken, { userId: user.id, usedAt: IsNull() }, { usedAt: new Date() });
      await m.insert(PasswordResetToken, {
        userId: user.id,
        tokenHash: hashResetCode(user.id, code),
        expiresAt: new Date(Date.now() + minutes * 60_000),
      });
    });
    const sent = await this.mail.send({ to: user.email, name: user.name, ...resetEmail(user.name, code, minutes) });
    this.logger.log(`Password reset requested for user ${user.id} (email ${sent ? 'sent' : 'not sent'})`);
    if (!sent && !this.config.isProduction) {
      // Dev / offline demo only: without mail the code is otherwise unreachable.
      this.logger.warn(`Reset code for user ${user.id} (dev only, mail not sent): ${code}`);
    }
    return { message: REQUESTED };
  }

  async reset(email: string, code: string, newPassword: string): Promise<MessageResponseDto> {
    const user = await this.findActiveUser(email);
    if (!user) throw new BadRequestException(INVALID);
    const password = await hashPassword(newPassword);

    // A wrong guess must be counted even though the request fails: decide inside,
    // let the transaction commit, then throw.
    const outcome = await this.dataSource.transaction(async (m): Promise<'ok' | 'invalid'> => {
      const now = new Date();
      const token = await m.findOne(PasswordResetToken, {
        where: { userId: user.id, usedAt: IsNull(), expiresAt: MoreThan(now) },
        order: { createdAt: 'DESC', id: 'DESC' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!token) return 'invalid';

      if (!sameHash(token.tokenHash, hashResetCode(user.id, code))) {
        const attempts = token.attempts + 1;
        const closed = attempts >= MAX_CODE_ATTEMPTS;
        await m.update(PasswordResetToken, { id: token.id }, { attempts, ...(closed ? { usedAt: now } : {}) });
        this.logger.log(`Wrong reset code for user ${user.id} (${attempts}/${MAX_CODE_ATTEMPTS}${closed ? ', code closed' : ''})`);
        return 'invalid';
      }

      await m.update(User, { id: user.id }, { password, passwordChangedAt: now });
      // This code and any other open code of the user stop working.
      await m.update(PasswordResetToken, { userId: user.id, usedAt: IsNull() }, { usedAt: now });
      this.logger.log(`Password reset completed for user ${user.id}`);
      return 'ok';
    });
    if (outcome !== 'ok') throw new BadRequestException(INVALID);
    return { message: 'Password updated. Please log in again.' };
  }

  /** Active, non-deleted customer by email (case-insensitive), or null. */
  private async findActiveUser(email: string): Promise<User | null> {
    const user = await this.dataSource
      .getRepository(User)
      .createQueryBuilder('u')
      .where('lower(u.email) = lower(:email)', { email })
      .getOne();
    return user?.isActive ? user : null;
  }

  /** Housekeeping: drop codes that expired more than a day ago. */
  @Cron(CronExpression.EVERY_HOUR)
  async cleanup(): Promise<void> {
    try {
      const { affected } = await this.dataSource
        .getRepository(PasswordResetToken)
        .delete({ expiresAt: LessThan(new Date(Date.now() - 24 * 3600_000)) });
      if (affected) this.logger.log(`Removed ${affected} old reset code(s)`);
    } catch (err) {
      this.logger.error(`Reset code cleanup failed: ${(err as Error).message}`);
    }
  }
}

function sameHash(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
