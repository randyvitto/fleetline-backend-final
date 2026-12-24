/**
 * Security regression tests (Secure SDLC report, chapter 7).
 * Each test name starts with its test-case id and the security requirement it verifies.
 * Runs the real AppModule against Postgres: `npm run test:e2e` (see README).
 */
import { sign } from 'jsonwebtoken';
import { DataSource } from 'typeorm';
import { Booking } from '../src/bookings/entities/booking.entity';
import { DEMO_ADMIN, DEMO_BOOKING_CODES, DEMO_USER, SEED_DRIVER_PASSWORD } from '../src/database/seed/seed-data';
import { createE2eApp, E2eApp, futurePeriod, lastCodeSentTo } from './e2e-app';

const BCRYPT_HASH = /\$2[aby]\$\d{2}\$/;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const unique = () => `${Date.now()}${Math.floor(Math.random() * 1e4)}`;

let t: E2eApp;
let demoToken: string;
let demoBookingId: number;

/** Registers a fresh customer and returns its token and email. */
async function newCustomer(): Promise<{ token: string; email: string; id: number }> {
  const email = `e2e-${unique()}@fleetline.test`;
  const res = await t.http().post('/auth/register').send({ name: 'E2E Customer', email, password: 'Str0ng-pass!' }).expect(201);
  return { token: res.body.accessToken, email, id: res.body.user.id };
}

/** Full admin login: password, then the emailed code. */
async function adminToken(): Promise<string> {
  const step1 = await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: DEMO_ADMIN.password }).expect(200);
  const code = lastCodeSentTo(t.mails, DEMO_ADMIN.email);
  const step2 = await t.http().post('/auth/admin/login/verify').send({ challengeId: step1.body.challengeId, code }).expect(200);
  return step2.body.accessToken;
}

beforeAll(async () => {
  // High limits here: rate limiting has its own test file (ratelimit.e2e-spec.ts).
  t = await createE2eApp({ THROTTLE_LIMIT: '100000', THROTTLE_AUTH_LIMIT: '100000' });
  const login = await t.http().post('/auth/login').send({ email: DEMO_USER.email, password: DEMO_USER.password }).expect(200);
  demoToken = login.body.accessToken;
  demoBookingId = (await t.app.get(DataSource).getRepository(Booking).findOneByOrFail({ bookingCode: DEMO_BOOKING_CODES.returnFlow })).id;
});

afterAll(async () => {
  await t?.app.close();
});

describe('SR-02 authentication on protected endpoints', () => {
  it('TC-01 SR-02: a protected endpoint without a token is rejected (401)', async () => {
    await t.http().get('/me').expect(401);
  });

  it('TC-02 SR-02: a malformed or forged token is rejected (401)', async () => {
    await t.http().get('/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
    const forged = sign({ sub: 1, kind: 'user' }, 'attacker-guessed-secret', { expiresIn: '1h' });
    await t.http().get('/me').set('Authorization', `Bearer ${forged}`).expect(401);
  });

  it('TC-03 SR-02: an expired token is rejected (401)', async () => {
    const expired = sign({ sub: 1, kind: 'user', exp: Math.floor(Date.now() / 1000) - 60 }, t.config.jwt.secret);
    await t.http().get('/me').set('Authorization', `Bearer ${expired}`).expect(401);
  });

  it('TC-04 SR-02: a valid customer token is accepted (200)', async () => {
    const res = await t.http().get('/me').set('Authorization', `Bearer ${demoToken}`).expect(200);
    expect(res.body.email).toBe(DEMO_USER.email);
  });

  it('TC-05 SR-02: wrong password is rejected with a generic message (no account enumeration)', async () => {
    const wrongPass = await t.http().post('/auth/login').send({ email: DEMO_USER.email, password: 'wrong-password' }).expect(401);
    const noUser = await t.http().post('/auth/login').send({ email: `nobody-${unique()}@fleetline.test`, password: 'whatever1' }).expect(401);
    expect(wrongPass.body.message).toBe(noUser.body.message);
  });

  it('TC-06 SR-02: a disabled account is locked out immediately, even with an unexpired token (401)', async () => {
    const victim = await newCustomer();
    await t.http().get('/me').set('Authorization', `Bearer ${victim.token}`).expect(200);
    const admin = await adminToken();
    await t.http().patch(`/admin/users/${victim.id}`).set('Authorization', `Bearer ${admin}`).send({ isActive: false }).expect(200);
    await t.http().get('/me').set('Authorization', `Bearer ${victim.token}`).expect(401);
  });

  it('TC-07 SR-02: a password reset logs out tokens issued before it (401), the new password works', async () => {
    const user = await newCustomer();
    await sleep(1100); // JWT iat has 1-second precision
    await t.http().post('/auth/request-reset-password').send({ email: user.email }).expect(200);
    const code = lastCodeSentTo(t.mails, user.email);
    await t.http().post('/auth/reset-password').send({ email: user.email, token: code, newPassword: 'N3w-password!' }).expect(200);
    await t.http().get('/me').set('Authorization', `Bearer ${user.token}`).expect(401);
    await t.http().post('/auth/login').send({ email: user.email, password: 'N3w-password!' }).expect(200);
  });

  it('TC-08 SR-02: password hashes never appear in API responses', async () => {
    const login = await t.http().post('/auth/login').send({ email: DEMO_USER.email, password: DEMO_USER.password }).expect(200);
    const me = await t.http().get('/me').set('Authorization', `Bearer ${demoToken}`).expect(200);
    const admin = await adminToken();
    const detail = await t.http().get(`/admin/users/${login.body.user.id}`).set('Authorization', `Bearer ${admin}`).expect(200);
    for (const body of [login.body, me.body, detail.body]) {
      const json = JSON.stringify(body);
      expect(json).not.toMatch(BCRYPT_HASH);
      expect(json).not.toMatch(/"password"/);
    }
  });
});

describe('SR-02 admin login second factor (emailed code)', () => {
  it('TC-09 SR-02: a correct admin password alone gives no token, only a challenge', async () => {
    const res = await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: DEMO_ADMIN.password }).expect(200);
    expect(res.body.mfaRequired).toBe(true);
    expect(res.body.challengeId).toEqual(expect.any(String));
    expect(res.body.accessToken).toBeUndefined();
    expect(res.body.sentTo).toBe('o*******@fleetline.test');
  });

  it('TC-10 SR-02: a wrong admin password is rejected (401) and no code is emailed', async () => {
    const before = t.mails.length;
    await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: 'wrong-password' }).expect(401);
    expect(t.mails.length).toBe(before);
  });

  it('TC-11 SR-02: password + correct code returns an admin token that opens admin routes', async () => {
    const token = await adminToken();
    await t.http().get('/admin/users').set('Authorization', `Bearer ${token}`).expect(200);
  });

  it('TC-12 SR-02: a code works only once (replay rejected, 401)', async () => {
    const step1 = await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: DEMO_ADMIN.password }).expect(200);
    const code = lastCodeSentTo(t.mails, DEMO_ADMIN.email);
    await t.http().post('/auth/admin/login/verify').send({ challengeId: step1.body.challengeId, code }).expect(200);
    await t.http().post('/auth/admin/login/verify').send({ challengeId: step1.body.challengeId, code }).expect(401);
  });

  it('TC-13 SR-02: after 5 wrong codes the challenge is closed, even the right code is then rejected', async () => {
    const step1 = await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: DEMO_ADMIN.password }).expect(200);
    const code = lastCodeSentTo(t.mails, DEMO_ADMIN.email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await t.http().post('/auth/admin/login/verify').send({ challengeId: step1.body.challengeId, code: wrong }).expect(401);
    }
    await t.http().post('/auth/admin/login/verify').send({ challengeId: step1.body.challengeId, code }).expect(401);
  });

  it('TC-14 SR-02: a new login invalidates the previous, still unused code', async () => {
    const first = await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: DEMO_ADMIN.password }).expect(200);
    const firstCode = lastCodeSentTo(t.mails, DEMO_ADMIN.email);
    await t.http().post('/auth/admin/login').send({ username: DEMO_ADMIN.username, password: DEMO_ADMIN.password }).expect(200);
    await t.http().post('/auth/admin/login/verify').send({ challengeId: first.body.challengeId, code: firstCode }).expect(401);
  });
});

describe('SR-05 role-based access (privilege escalation)', () => {
  it('TC-15 SR-05: a customer token on an admin endpoint is refused (403)', async () => {
    await t.http().get('/admin/users').set('Authorization', `Bearer ${demoToken}`).expect(403);
    await t.http().get('/admin/cars').set('Authorization', `Bearer ${demoToken}`).expect(403);
  });

  it('TC-16 SR-05: a driver token on customer and admin endpoints is refused (403)', async () => {
    const driver = await t.http().post('/auth/driver/login').send({ username: 'agus', password: SEED_DRIVER_PASSWORD }).expect(200);
    const token = driver.body.accessToken;
    await t.http().get('/driver/me').set('Authorization', `Bearer ${token}`).expect(200);
    await t.http().get('/me').set('Authorization', `Bearer ${token}`).expect(403);
    await t.http().get('/admin/users').set('Authorization', `Bearer ${token}`).expect(403);
  });

  it('TC-17 SR-05: a token whose role claim was edited is rejected (signature check, 401)', async () => {
    const [header, payload, signature] = demoToken.split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const tampered = Buffer.from(JSON.stringify({ ...claims, kind: 'admin' })).toString('base64url');
    await t.http().get('/admin/users').set('Authorization', `Bearer ${header}.${tampered}.${signature}`).expect(401);
  });
});

describe('SR-08 resource ownership', () => {
  it('TC-18 SR-08: a customer can read their own booking (200)', async () => {
    const res = await t.http().get(`/bookings/${demoBookingId}`).set('Authorization', `Bearer ${demoToken}`).expect(200);
    expect(res.body.bookingCode).toBe(DEMO_BOOKING_CODES.returnFlow);
  });

  it("TC-19 SR-08: another customer cannot read, pay or cancel someone else's booking (404, no data)", async () => {
    const other = await newCustomer();
    const auth = { Authorization: `Bearer ${other.token}` };
    const read = await t.http().get(`/bookings/${demoBookingId}`).set(auth).expect(404);
    expect(JSON.stringify(read.body)).not.toContain(DEMO_BOOKING_CODES.returnFlow);
    await t.http().post(`/bookings/${demoBookingId}/pay`).set(auth).expect(404);
    await t.http().post(`/bookings/${demoBookingId}/cancel`).set(auth).expect(404);
    const list = await t.http().get('/bookings').set(auth).expect(200);
    expect(list.body).toEqual([]);
  });
});

describe('SR-07 server-side input validation', () => {
  it('TC-20 SR-07: an invalid registration body is rejected with field errors (400)', async () => {
    const res = await t.http().post('/auth/register').send({ name: 'x', email: 'not-an-email', password: 'short' }).expect(400);
    expect(res.body.message).toEqual(expect.arrayContaining([expect.stringContaining('email')]));
  });

  it('TC-21 SR-07: unknown fields (mass assignment) are stripped, not applied', async () => {
    const user = await newCustomer();
    const auth = { Authorization: `Bearer ${user.token}` };
    await t.http().patch('/me').set(auth).send({ name: 'Renamed', email: 'hijack@evil.test', isActive: false, role: 'admin' }).expect(200);
    const me = await t.http().get('/me').set(auth).expect(200);
    expect(me.body.name).toBe('Renamed');
    expect(me.body.email).toBe(user.email);
  });

  it('TC-22 SR-07: a non-numeric id in the path is rejected (400)', async () => {
    await t.http().get('/bookings/abc').set('Authorization', `Bearer ${demoToken}`).expect(400);
  });
});

describe('SR-01 SQL injection', () => {
  it('TC-23 SR-01: an injection payload as login email is rejected by validation (400)', async () => {
    await t.http().post('/auth/login').send({ email: "' OR '1'='1' --", password: 'x' }).expect(400);
  });

  it('TC-24 SR-01: an injection payload as admin username/password does not log in (401)', async () => {
    await t.http().post('/auth/admin/login').send({ username: "operator' OR '1'='1' --", password: "' OR '1'='1" }).expect(401);
  });

  it('TC-25 SR-01: an injection payload in a search parameter is treated as plain text (200, no rows, no DB error)', async () => {
    const admin = await adminToken();
    const res = await t.http()
      .get('/admin/users')
      .query({ search: "' OR 1=1; DROP TABLE users; --" })
      .set('Authorization', `Bearer ${admin}`)
      .expect(200);
    expect(res.body.items).toEqual([]);
    // users table still there and intact
    await t.http().post('/auth/login').send({ email: DEMO_USER.email, password: DEMO_USER.password }).expect(200);
  });

  it('TC-26 SR-01: an injection payload in an enum filter is rejected (400), a valid filter works (200)', async () => {
    await t.http().get('/cars').query({ ...futurePeriod(), transmission: 'manual' }).expect(200);
    const res = await t.http().get('/cars').query({ ...futurePeriod(), transmission: "manual' OR '1'='1" }).expect(400);
    expect(res.body.message).toEqual([expect.stringContaining('transmission')]);
  });

  it('TC-27 SR-01: a stacked-query payload in a path id is rejected (400)', async () => {
    await t.http().get(`/bookings/${encodeURIComponent('1; DELETE FROM bookings')}`).set('Authorization', `Bearer ${demoToken}`).expect(400);
  });
});
