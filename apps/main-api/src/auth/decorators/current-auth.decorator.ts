import { createParamDecorator, ExecutionContext, InternalServerErrorException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthContext } from '../auth.types';

/** The authenticated caller, set by AuthGuard. Use only on @Auth routes. */
export const CurrentAuth = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthContext => {
  const auth = ctx.switchToHttp().getRequest<Request>().auth;
  if (!auth) throw new InternalServerErrorException('CurrentAuth used on a route without @Auth');
  return auth;
});
