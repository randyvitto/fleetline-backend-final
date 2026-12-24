/**
 * Rate limiting (Secure SDLC report, chapter 7): T-04 request flooding,
 * T-06 booking bots, T-02 credential guessing. Low limits on purpose.
 */
import { DEMO_USER } from '../src/database/seed/seed-data';
import { createE2eApp, E2eApp, futurePeriod } from './e2e-app';

const AUTH_LIMIT = 5;
const GLOBAL_LIMIT = 30;

let t: E2eApp;

beforeAll(async () => {
  t = await createE2eApp({ THROTTLE_AUTH_LIMIT: String(AUTH_LIMIT), THROTTLE_LIMIT: String(GLOBAL_LIMIT), THROTTLE_TTL_SECONDS: '60' });
});

afterAll(async () => {
  await t?.app.close();
});

describe('SR-04 per-IP rate limiting', () => {
  it(`TC-28 SR-04: login is limited to ${AUTH_LIMIT} tries per minute per IP, then 429 even with the right password`, async () => {
    for (let i = 0; i < AUTH_LIMIT; i++) {
      await t.http().post('/auth/login').send({ email: DEMO_USER.email, password: `guess-${i}` }).expect(401);
    }
    const blocked = await t.http().post('/auth/login').send({ email: DEMO_USER.email, password: DEMO_USER.password }).expect(429);
    expect(blocked.headers['retry-after-auth']).toBeDefined();
  });

  it('TC-29 SR-04: while login is blocked, normal browsing still works (no collateral lockout)', async () => {
    await t.http().get('/cars').query(futurePeriod()).expect(200);
  });

  it(`TC-30 SR-04: any route is limited to ${GLOBAL_LIMIT} requests per minute per IP (flood -> 429)`, async () => {
    for (let i = 0; i < GLOBAL_LIMIT; i++) await t.http().get('/health').expect(200);
    const flooded = await t.http().get('/health').expect(429);
    expect(flooded.body.message).toMatch(/too many requests/i);
  });
});
