export type AuthKind = 'user' | 'admin' | 'driver';

/** JWT payload. `sub` is the user, admin or driver id depending on `kind`. */
export interface AuthPayload {
  sub: number;
  kind: AuthKind;
  /** Issued-at, seconds (added by jsonwebtoken). */
  iat?: number;
}

/** What the guard attaches to the request after a successful check. */
export interface AuthContext {
  id: number;
  kind: AuthKind;
  /** Only for admins. */
  role?: 'super_admin' | 'operator';
}

declare module 'express' {
  interface Request {
    auth?: AuthContext;
  }
}
