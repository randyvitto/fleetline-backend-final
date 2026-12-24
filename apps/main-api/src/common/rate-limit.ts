import { ExecutionContext, SetMetadata } from '@nestjs/common';
import { ThrottlerModuleOptions } from '@nestjs/throttler';
import { MainConfig } from '../config/app.config';

const STRICT_KEY = 'fleetline:strict-rate-limit';

/**
 * Marks a route (or controller) for the stricter "auth" limit on top of the
 * global one: used on login, register, password reset and admin OTP routes,
 * where each extra request is another credential guess.
 */
export const StrictRateLimit = () => SetMetadata(STRICT_KEY, true);

function isStrict(context: ExecutionContext): boolean {
  return !!(Reflect.getMetadata(STRICT_KEY, context.getHandler()) || Reflect.getMetadata(STRICT_KEY, context.getClass()));
}

/** Only HTTP is limited: the TCP channel from payment-service is internal. */
const notHttp = (context: ExecutionContext) => context.getType() !== 'http';

/**
 * Two per-IP limits, both counted per route:
 * - default: every HTTP route (T-04 request flooding, T-06 booking bots)
 * - auth: only routes marked with @StrictRateLimit() (T-02 credential guessing)
 */
export function throttlerOptions(config: MainConfig): ThrottlerModuleOptions {
  const { ttlMs, limit, authLimit } = config.throttle;
  return {
    errorMessage: 'Too many requests, please slow down and try again later.',
    throttlers: [
      { name: 'default', ttl: ttlMs, limit, skipIf: notHttp },
      { name: 'auth', ttl: ttlMs, limit: authLimit, skipIf: (c) => notHttp(c) || !isStrict(c) },
    ],
  };
}
