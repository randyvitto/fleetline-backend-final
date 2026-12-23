import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { AuthKind } from '../auth.types';

export const AUTH_KIND_KEY = 'fleetline:auth-kind';

/**
 * Protects a controller or route. `@Auth('user')` lets only customers in,
 * `@Auth('admin')` only admins, `@Auth('driver')` only drivers. Enforced by the global AuthGuard; routes
 * without @Auth are public.
 */
export function Auth(kind: AuthKind) {
  return applyDecorators(
    SetMetadata(AUTH_KIND_KEY, kind),
    ApiBearerAuth(),
    ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' }),
    ApiForbiddenResponse({ description: `Token is not a${kind === 'admin' ? 'n' : ''} ${kind} token` }),
  );
}
