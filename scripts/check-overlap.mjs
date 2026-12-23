// Proves the anti double-booking exclusion constraints directly in Postgres.
// Needs the seed (`npm run seed`). Everything runs in one transaction that is
// ROLLED BACK at the end, so the database is left unchanged.
//
//   npm run db:check-overlap
import pg from 'pg';

const client = new pg.Client({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USER ?? 'fleetline',
  password: process.env.DB_PASSWORD ?? 'fleetline',
  database: process.env.DB_NAME ?? 'fleetline',
});

let failures = 0;
let seq = 0;

async function one(sql, params) {
  const { rows } = await client.query(sql, params);
  if (!rows[0]) throw new Error(`Seed data missing for: ${sql} (run npm run seed first)`);
  return rows[0];
}

/** Inserts a booking inside a savepoint; returns null on success or the pg error. */
async function tryInsert({ carId, driverId = null, start, end, status = 'pending_payment' }) {
  await client.query('SAVEPOINT s');
  try {
    await client.query(
      `INSERT INTO bookings (booking_code, user_id, car_id, driver_id, start_date, end_date, with_driver,
                             days, daily_price, rental_amount, driver_fee, deposit_amount, status)
       VALUES ($1, $2, $3, $4, CAST($5 AS timestamptz), CAST($6 AS timestamptz), $7, 1, 1, 1, 0, 0, $8)`,
      [`FL-CHECK-${++seq}`, userId, carId, driverId, start, end, driverId !== null, status],
    );
    await client.query('RELEASE SAVEPOINT s');
    return null;
  } catch (err) {
    await client.query('ROLLBACK TO SAVEPOINT s');
    return err;
  }
}

function expectRejected(label, err, constraint) {
  const ok = err && err.code === '23P01' && err.constraint === constraint;
  if (!ok) failures++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  console.log(`      -> ${err ? `${err.code} ${err.constraint ?? ''} ${err.message}` : 'inserted (expected rejection)'}`);
}

function expectAccepted(label, err) {
  if (err) failures++;
  console.log(`${err ? 'FAIL' : 'PASS'}  ${label}`);
  if (err) console.log(`      -> ${err.code} ${err.constraint ?? ''} ${err.message}`);
}

let userId;

await client.connect();
try {
  await client.query('BEGIN');

  const existing = await one(
    `SELECT b.id, b.car_id, b.start_date, b.end_date, c.model
       FROM bookings b JOIN cars c ON c.id = b.car_id
      WHERE b.booking_code = 'FL-DEMO-WKND'`,
  );
  userId = (await one(`SELECT id FROM users WHERE email = 'demo@fleetline.test'`)).id;
  const otherCarId = (await one(`SELECT id FROM cars WHERE license_plate = 'B 1102 FLT'`)).id;
  const thirdCarId = (await one(`SELECT id FROM cars WHERE license_plate = 'B 1103 FLT'`)).id;
  const driverId = (await one(`SELECT id FROM drivers ORDER BY id LIMIT 1`)).id;

  const start = existing.start_date.toISOString();
  const end = existing.end_date.toISOString();
  const shift = (iso, hours) => new Date(new Date(iso).getTime() + hours * 3600_000).toISOString();
  console.log(`Existing booking FL-DEMO-WKND: ${existing.model} ${start} -> ${end}\n`);

  // --- car overlap ---------------------------------------------------------
  expectRejected(
    'Same car, exact same dates',
    await tryInsert({ carId: existing.car_id, start, end }),
    'bookings_no_car_overlap',
  );
  expectRejected(
    'Same car, partial overlap (starts 1 day later)',
    await tryInsert({ carId: existing.car_id, start: shift(start, 24), end: shift(end, 24) }),
    'bookings_no_car_overlap',
  );
  expectAccepted(
    'Same car, back-to-back (starts exactly when the other ends, [) range)',
    await tryInsert({ carId: existing.car_id, start: end, end: shift(end, 24) }),
  );
  expectAccepted(
    'Same car, same dates, but status expired (outside the constraint)',
    await tryInsert({ carId: existing.car_id, start, end, status: 'expired' }),
  );
  expectAccepted('Different car, same dates', await tryInsert({ carId: otherCarId, start, end }));

  // --- releasing the car -----------------------------------------------------
  await client.query('SAVEPOINT release');
  await client.query(`UPDATE bookings SET status = 'cancelled' WHERE id = $1`, [existing.id]);
  expectAccepted(
    'Same car, same dates after the first booking is cancelled (car released)',
    await tryInsert({ carId: existing.car_id, start, end }),
  );
  await client.query('ROLLBACK TO SAVEPOINT release');

  // --- driver overlap --------------------------------------------------------
  const weekAfter = { start: shift(start, 7 * 24), end: shift(end, 7 * 24) };
  expectAccepted(
    'Driver assigned to one car the week after',
    await tryInsert({ carId: otherCarId, driverId, ...weekAfter }),
  );
  expectRejected(
    'Same driver, overlapping dates, different car',
    await tryInsert({ carId: thirdCarId, driverId, start: shift(weekAfter.start, 12), end: shift(weekAfter.end, 12) }),
    'bookings_no_driver_overlap',
  );
} finally {
  await client.query('ROLLBACK').catch(() => {});
  await client.end();
}

console.log(failures === 0 ? '\nAll checks passed (transaction rolled back, no data changed).' : `\n${failures} check(s) FAILED.`);
process.exit(failures === 0 ? 0 : 1);
