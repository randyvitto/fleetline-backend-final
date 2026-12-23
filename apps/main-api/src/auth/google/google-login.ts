/** Pure decision for POST /auth/google, given what the database already knows. */

export type GoogleLoginDecision =
  /** (google, sub) is already linked: log that user in. */
  | { action: 'login'; userId: number }
  /** A user with the same verified email exists: link the Google account to it. */
  | { action: 'link'; userId: number }
  /** Nobody matches: create a user without password/phone, then link. */
  | { action: 'create' }
  /** The email is taken but Google does not vouch for it: refuse to take over the account. */
  | { action: 'conflict' };

export function decideGoogleLogin(input: {
  linkedUserId: number | null;
  userIdWithSameEmail: number | null;
  emailVerified: boolean;
}): GoogleLoginDecision {
  if (input.linkedUserId !== null) return { action: 'login', userId: input.linkedUserId };
  if (input.userIdWithSameEmail !== null) {
    return input.emailVerified ? { action: 'link', userId: input.userIdWithSameEmail } : { action: 'conflict' };
  }
  return { action: 'create' };
}
