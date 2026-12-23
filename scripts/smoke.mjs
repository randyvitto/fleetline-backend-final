#!/usr/bin/env node
/**
 * End-to-end smoke test of the booth flow, through the public API only.
 *
 *   npm run smoke
 *
 * Needs both services running with MIDTRANS_MOCK=true and the seed applied
 * (admin operator/admin123). Creates a fresh user each run, so it can be run
 * repeatedly. Exit code 0 = all good.
 *
 * Env: SMOKE_API_URL (default http://localhost:4000),
 *      SMOKE_PAYMENT_URL (default http://localhost:4002),
 *      SMOKE_ADMIN_USER / SMOKE_ADMIN_PASSWORD (default operator / admin123).
 */

const API = (process.env.SMOKE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');
const PAY = (process.env.SMOKE_PAYMENT_URL ?? 'http://localhost:4002').replace(/\/+$/, '');
const ADMIN_USER = process.env.SMOKE_ADMIN_USER ?? 'operator';
const ADMIN_PASSWORD = process.env.SMOKE_ADMIN_PASSWORD ?? 'admin123';

// A valid 1x1 PNG: passes the server's magic-byte check.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

let step = 0;
const started = Date.now();

function ok(message) {
  console.log(`  ✓ ${String(++step).padStart(2)}. ${message}`);
}

function fail(message, detail) {
  console.error(`  ✗ ${String(++step).padStart(2)}. ${message}`);
  if (detail !== undefined) console.error(`       ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`);
  process.exit(1);
}

function expect(cond, message, detail) {
  if (!cond) fail(message, detail);
  ok(message);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function http(base, method, path, { token, json, form } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  let body;
  if (json !== undefined) {
    headers['content-type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = new FormData();
    for (const [k, v] of Object.entries(form)) {
      if (k === 'photo') body.append('photo', new Blob([PNG], { type: 'image/png' }), 'photo.png');
      else body.append(k, String(v));
    }
  }
  let res;
  try {
    res = await fetch(base + path, { method, headers, body });
  } catch (err) {
    fail(`${method} ${base}${path} is reachable`, err.cause?.code ?? err.message);
  }
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, data };
}

const api = (method, path, opts) => http(API, method, path, opts);

/** Expects a status; returns the body. */
async function must(status, method, path, opts, label) {
  const res = await api(method, path, opts);
  if (res.status !== status) fail(`${label ?? `${method} ${path}`} -> ${status}`, { status: res.status, body: res.data });
  return res.data;
}

/** Midnight-ish local start dates far ahead, random so repeated runs rarely meet. */
function period(offsetDays, days) {
  const start = new Date();
  start.setUTCDate(start.getUTCDate() + offsetDays);
  start.setUTCHours(2, 0, 0, 0); // 09:00 Jakarta
  const end = new Date(start.getTime() + days * 86_400_000);
  return { startDate: start.toISOString(), endDate: end.toISOString() };
}

const plusDays = (iso, days) => new Date(new Date(iso).getTime() + days * 86_400_000).toISOString();

async function waitFor(label, check, timeoutMs = 10_000) {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > until) fail(label, 'timed out');
    await sleep(500);
  }
}

// ------------------------------------------------------------------------

console.log(`FleetLine smoke test against ${API} (payments ${PAY})\n`);

const health = await http(API, 'GET', '/health');
expect(health.status === 200, 'main-api is up');
const payHealth = await http(PAY, 'GET', '/health');
expect(payHealth.status === 200, 'payment-service is up');

// 1. Register and paperwork
const email = `smoke-${Date.now()}@fleetline.test`;
const reg = await must(201, 'POST', '/auth/register', { json: { name: 'Smoke Tester', email, password: 'smoke1234' } }, 'register');
const user = reg.accessToken;
expect(!!user && !('password' in (reg.user ?? {})), 'registered a new user (no password hash returned)');

const before = await must(200, 'GET', '/me/booking-readiness?withDriver=false', { token: user });
expect(before.ready === false && before.missing.length >= 3, 'readiness lists what is missing', before.missing);

await must(200, 'PATCH', '/me', { token: user, json: { phoneNumber: '+628120000' + String(Date.now()).slice(-4) } }, 'set phone');
const nik = `3171${String(Date.now()).slice(-12)}`;
await must(201, 'POST', '/me/identity-documents', { token: user, form: { type: 'ktp', number: nik, issuingCountry: 'ID', photo: true } }, 'upload KTP');
const sim = `SM${String(Date.now()).slice(-10)}`;
await must(201, 'POST', '/me/driving-license', {
  token: user,
  form: { number: sim, issuingCountry: 'ID', issueDate: '2023-01-15', expiryDate: '2033-01-15', photo: true },
}, 'upload SIM');
const after = await must(200, 'GET', '/me/booking-readiness?withDriver=false', { token: user });
expect(after.ready === true, 'paperwork complete: ready to book');

// 2. Dates first, filter 7 seats, quote
const offset = 120 + Math.floor(Math.random() * 200);
const p = period(offset, 2);
const search = await must(200, 'GET', `/cars/available?startDate=${encodeURIComponent(p.startDate)}&endDate=${encodeURIComponent(p.endDate)}&seats=7`, { token: user });
const car = search.cars.find((c) => c.seats >= 7);
expect(!!car, `found a free 7-seater for ${p.startDate.slice(0, 10)} (${search.count} result(s))`, search);
const quote = car.quote;
expect(
  quote.lines.some((l) => l.id === 'rental') && quote.lines.some((l) => l.id === 'deposit' && l.refundable),
  'quote shows rental and refundable deposit as separate lines',
  quote,
);

// 3. Book, then the same dates again -> 409
const created = await must(201, 'POST', '/bookings', { token: user, json: { carId: car.id, ...p } }, 'book the 7-seater');
const booking = created.booking;
const payment = created.payment;
expect(booking.status === 'pending_payment' && payment?.status === 'pending', `booked ${booking.bookingCode}: pending_payment`, created);
expect(payment.environment === 'mock', 'payment-service runs with MIDTRANS_MOCK=true', payment.environment);
expect(payment.items.some((i) => i.id === 'deposit'), 'Snap items include a separate deposit line', payment.items);

const again = await api('POST', '/bookings', { token: user, json: { carId: car.id, ...p } });
expect(again.status === 409 && again.data.reason === 'car_unavailable', 'same car, same dates again -> 409 car_unavailable', again.data);

// 4. Pay (mock) -> confirmed
const paid = await http(PAY, 'POST', `/mock/${payment.orderId}/pay`);
expect(paid.status < 400, 'paid on the Midtrans mock page', paid.data);
const status = await waitFor('booking confirmed after payment', async () => {
  const s = await must(200, 'GET', `/bookings/${booking.id}/payment`, { token: user });
  return s.bookingStatus === 'confirmed' ? s : null;
});
expect(status.depositStatus === 'held' && status.payment.status === 'paid', 'booking confirmed, deposit held');
const receipt = await must(200, 'GET', `/bookings/${booking.id}/receipt`, { token: user });
expect(receipt.receipts.length === 1 && receipt.totalPaid === payment.amount, `receipt stored (${receipt.receipts[0].receiptNumber})`);

// 5. Pickup inspection with a damage mark (operator)
const adminLogin = await must(200, 'POST', '/auth/admin/login', { json: { username: ADMIN_USER, password: ADMIN_PASSWORD } }, 'admin login');
const admin = adminLogin.accessToken;
const pickupInsp = await must(201, 'POST', `/admin/bookings/${booking.id}/inspections/pickup`, { token: admin, json: { notes: 'Fuel full' } }, 'start pickup inspection');
const scratch = await must(201, 'POST', `/admin/inspections/${pickupInsp.id}/marks`, {
  token: admin,
  form: { zone: 'driver_door', hasDamage: true, damageType: 'scratch', note: 'Scratch below the handle', photo: true },
}, 'pickup mark');
await must(201, 'POST', `/admin/inspections/${pickupInsp.id}/marks`, { token: admin, form: { zone: 'rear_bumper', hasDamage: false, photo: true } }, 'pickup mark 2');
expect(!!scratch.photoUrl && !!scratch.takenAt, `pickup photo of a scratch on driver_door (taken ${scratch.takenAt})`);
const picked = await must(200, 'POST', `/admin/bookings/${booking.id}/pickup`, { token: admin, json: {} }, 'complete pickup');
expect(picked.status === 'in_progress' && !!picked.pickedUpAt, 'pickup completed: in_progress');

// 6. Extend: blocked by the next reservation, then allowed
const next = { startDate: plusDays(p.endDate, 2), endDate: plusDays(p.endDate, 4) };
const blocker = await must(201, 'POST', '/bookings', { token: user, json: { carId: car.id, ...next } }, 'next reservation on the same car');
const tooFar = await api('POST', `/bookings/${booking.id}/extend`, { token: user, json: { newEndDate: plusDays(p.endDate, 3) } });
expect(
  tooFar.status === 409 && tooFar.data.reason === 'next_reservation' && tooFar.data.maxExtendableUntil === next.startDate,
  `extend past the next reservation -> 409, maxExtendableUntil ${tooFar.data.maxExtendableUntil}`,
  tooFar.data,
);
const extended = await must(200, 'POST', `/bookings/${booking.id}/extend`, { token: user, json: { newEndDate: plusDays(p.endDate, 1) } }, 'extend by one day');
expect(extended.booking.days === 3 && extended.payment?.purpose === 'extension', `extended by 1 day (${extended.extension.orderId})`);
await http(PAY, 'POST', `/mock/${extended.payment.orderId}/pay`);
await waitFor('extension paid', async () => {
  const b = await must(200, 'GET', `/bookings/${booking.id}/payment`, { token: user });
  return b.latestExtension?.status === 'paid';
});
ok('extension paid');
await must(200, 'POST', `/bookings/${blocker.booking.id}/cancel`, { token: user }, 'cancel the blocker');

// 7. Return inspection: the old scratch again, plus a new dent
const returnInsp = await must(201, 'POST', `/admin/bookings/${booking.id}/inspections/return`, { token: admin, json: {} }, 'start return inspection');
await must(201, 'POST', `/admin/inspections/${returnInsp.id}/marks`, {
  token: admin,
  form: { zone: 'driver_door', hasDamage: true, damageType: 'scratch', photo: true },
}, 'return mark');
await must(201, 'POST', `/admin/inspections/${returnInsp.id}/marks`, {
  token: admin,
  form: { zone: 'rear_bumper', hasDamage: true, damageType: 'dent', note: 'New dent', photo: true },
}, 'return mark 2');
ok('return photos added');

// 8. Compare: pre-existing vs new damage
const cmp = await must(200, 'GET', `/bookings/${booking.id}/inspections/compare`, { token: user });
const zone = (name) => cmp.zones.find((z) => z.zone === name);
expect(zone('driver_door').status === 'pre_existing', 'compare: driver_door scratch was pre-existing');
expect(zone('rear_bumper').status === 'new_damage', 'compare: rear_bumper dent is new_damage', cmp.summary);

// 9. Return with the deposit decision
const returned = await must(200, 'POST', `/admin/bookings/${booking.id}/return`, {
  token: admin,
  json: { depositDecision: 'withhold', depositNote: 'New dent on the rear bumper' },
}, 'complete return');
expect(returned.status === 'completed' && returned.depositStatus === 'withheld', 'return completed: deposit withheld with a note');

const notes = await must(200, 'GET', '/notifications', { token: user });
expect(notes.some((n) => n.type === 'booking_confirmed' && n.bookingId === booking.id), 'booking_confirmed notification received');

console.log(`\nAll ${step} checks passed in ${((Date.now() - started) / 1000).toFixed(1)} s (booking ${booking.bookingCode}).`);
