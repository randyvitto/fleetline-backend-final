# FleetLine Backend

API backend of **FleetLine**, a car-rental app. Customers pick dates, filter cars, get a price quote, pay a booking and go through pickup and return inspections. Admins manage cars, drivers and customers; company drivers see their schedule in a driver app.

Group: David Ryan Lie, Joshua Darren Chandra, Randy Marchvitto, Timothy Abraham Kristianto.

## 1. Technology stack and requirements

| Part | Technology |
|---|---|
| Runtime | Node.js **20.6 or newer** (tested on 26), npm |
| Framework | NestJS 11 (TypeScript), monorepo with two services |
| Database | PostgreSQL 16 via TypeORM (migrations run automatically on start) |
| Auth | JWT bearer tokens, bcrypt password hashes, emailed sign-in code for admins |
| Payments | Midtrans Snap, or an offline mock (`MIDTRANS_MOCK=true`, the default) |
| Tooling | Docker Desktop (for PostgreSQL), Jest + Supertest for tests |

```
apps/main-api          REST API for the mobile app, admin panel and driver app (port 4000)
apps/payment-service   payments and the Midtrans webhook (HTTP 4002, internal TCP 4003)
libs/shared            config and payment contracts shared by both services
```

## 2. Install dependencies

```bash
npm ci
```

## 3. Database setup

Start PostgreSQL in Docker. The first start also creates the `fleetline_payment` database:

```bash
docker compose up -d postgres
```

The tables are created by the migrations the first time an app starts; nothing else needs to be done by hand.

## 4. Environment variables

```bash
cp .env.example .env
```

Every variable is listed with a comment in [.env.example](.env.example). The defaults work for local development. The important ones:

| Variable | Purpose |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection |
| `JWT_SECRET` | Token signing key. **Required in production** (the app refuses to start without it) |
| `CORS_ORIGINS` | Browser origins allowed to call the API (admin panel) |
| `THROTTLE_LIMIT`, `THROTTLE_AUTH_LIMIT`, `THROTTLE_TTL_SECONDS` | Per-IP rate limits (429 when exceeded) |
| `TRUST_PROXY` | `true` behind a reverse proxy so rate limits see the client IP |
| `ADMIN_MFA_MINUTES` | Lifetime of the admin sign-in code |
| `BREVO_API_KEY`, `MAIL_FROM_EMAIL` | Email sending (reset codes, admin sign-in codes) |
| `MIDTRANS_MOCK`, `MIDTRANS_SERVER_KEY` | Payment mode |

Never commit `.env`: it is ignored by git and contains the real secrets.

## 5. Start the backend

Development (two terminals):

```bash
npm run dev:payment
npm run dev:main
```

Or everything in Docker:

```bash
docker compose up -d --build
```

Production build:

```bash
npm run build
npm run start:payment
npm run start:main
```

The API runs on `http://localhost:4000`.

## 6. Demo data and test accounts

```bash
npm run seed
```

The seed is synthetic data for local and classroom use only. Run it again to reset the demo.

| Role | Login | Password |
|---|---|---|
| Customer | `demo@fleetline.test` | `demo1234` |
| Admin | `operator` | `admin123` + emailed code |
| Drivers | `agus`, `dewi`, `yusuf` | `driver123` |

**Admin sign-in is two steps.** `POST /auth/admin/login` checks the password and emails a 6-digit code to the admin (`operator@fleetline.test`); `POST /auth/admin/login/verify` with that code returns the token. Without `BREVO_API_KEY` (local demo) no email is sent, and the code is printed in the main-api log instead:

```
WARN [AdminMfaService] Admin sign-in code for admin 1 (dev only, mail not sent): 123456
```

## 7. Connect the mobile app

Set the app's API base URL to the computer running main-api:

| Where the app runs | Base URL |
|---|---|
| Android emulator | `http://10.0.2.2:4000` |
| iOS simulator | `http://localhost:4000` |
| Physical phone (same Wi-Fi) | `http://<computer LAN IP>:4000`, e.g. `http://192.168.1.20:4000` |

Send the token from `/auth/login` as `Authorization: Bearer <accessToken>`. CORS only applies to browsers: add the admin panel's origin to `CORS_ORIGINS`; the mobile app needs no CORS entry.

## 8. API documentation

- Swagger UI: `http://localhost:4000/docs`, with every endpoint, request body and response. Click **Authorize** to paste a token.
- [docs/api.http](docs/api.http): a ready-to-run request collection (VS Code REST Client) for the main flows.
- [docs/schema.dbml](docs/schema.dbml): the database schema (paste into dbdiagram.io).

## 9. Run the tests

| Command | What it runs | Needs |
|---|---|---|
| `npm test` | Unit tests (pricing, booking rules, reset codes, admin codes, image checks, webhook signatures) | nothing |
| `npm run test:e2e` | **Security regression tests** TC-01 to TC-30 against the real app: authentication, admin second factor, roles, ownership, input validation, SQL injection, rate limits | PostgreSQL running (step 3) |

The e2e tests use their own database (`fleetline_e2e`), so the demo data is not touched.

The same checks run on every push in GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)):
- build and unit tests
- security e2e tests
- `npm audit` (fails on high or critical advisories)
- gitleaks secret scan
- Semgrep static analysis

## 10. Security controls at a glance

| Control | Where |
|---|---|
| JWT check, role check, disabled-account check on every protected route | `apps/main-api/src/auth/auth.guard.ts`, `@Auth('user' / 'admin' / 'driver')` |
| Admin second factor (emailed code, single use, 5 tries, 5 minutes) | `apps/main-api/src/auth/admin-mfa.service.ts` |
| Per-IP rate limiting, stricter on `/auth/*` | `apps/main-api/src/common/rate-limit.ts` |
| Users only see their own bookings and documents | `findOwned` in `apps/main-api/src/bookings/bookings.service.ts` |
| bcrypt password hashing | `apps/main-api/src/auth/password.ts` |
| Server-side validation, unknown fields stripped | `apps/main-api/src/http-setup.ts` + DTOs |
| Parameterized SQL only (TypeORM) | all services |
| Midtrans webhook signature check | `apps/payment-service/src/midtrans/midtrans.utils.ts` |
