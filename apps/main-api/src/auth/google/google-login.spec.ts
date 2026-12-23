import { decideGoogleLogin } from './google-login';

describe('decideGoogleLogin', () => {
  it('logs in the user already linked to (google, sub), even if the email changed', () => {
    expect(decideGoogleLogin({ linkedUserId: 7, userIdWithSameEmail: 9, emailVerified: true })).toEqual({
      action: 'login',
      userId: 7,
    });
  });

  it('links to an existing user by verified email', () => {
    expect(decideGoogleLogin({ linkedUserId: null, userIdWithSameEmail: 9, emailVerified: true })).toEqual({
      action: 'link',
      userId: 9,
    });
  });

  it('never links by an unverified email (account takeover)', () => {
    expect(decideGoogleLogin({ linkedUserId: null, userIdWithSameEmail: 9, emailVerified: false })).toEqual({
      action: 'conflict',
    });
  });

  it('creates a new user when nothing matches', () => {
    expect(decideGoogleLogin({ linkedUserId: null, userIdWithSameEmail: null, emailVerified: true })).toEqual({
      action: 'create',
    });
  });
});
