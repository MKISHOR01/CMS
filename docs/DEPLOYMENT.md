# Deployment

## What you need
1. PostgreSQL 14+ (SQLite is for local development only).
2. Somewhere to run two Node 20 processes: the API and the website/admin (or use the Docker files).
3. HTTPS in front of both, with the API and website on addresses your visitors can reach.
4. Recommended: an SMTP account (password reset, notifications, approvals), S3-compatible storage + CDN for images.

## Docker (recommended)
```bash
cp .env.docker.example .env.docker      # fill in every value; generate secrets with: openssl rand -hex 32
docker compose --env-file .env.docker up --build
```
Starts PostgreSQL, the API (applies migrations, creates the first super admin from `SEED_SUPERADMIN_*` if the database is empty) and the website. `docker/*.Dockerfile` and `docker-compose.yml` were written but **not run** by the author: expect to adjust on first use.

`NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_ADMIN_PATH` are baked into the website at build time. `API_URL` (server-side address of the API) is read at runtime.

## Without Docker
```bash
npm ci && npm run build:shared
cd apps/api
npm run db:postgres:sync && npm run db:postgres:generate     # use the PostgreSQL twin of the schema
DATABASE_URL=postgresql://user:pass@host:5432/cms npm run db:postgres:deploy   # applies migrations
npm run build && NODE_ENV=production node dist/main.js
cd ../admin && NEXT_PUBLIC_API_URL=https://api.example.com/api/v1 NEXT_PUBLIC_ADMIN_PATH=your-secret npm run build && npm start
```
The Prisma client is generated for ONE engine. Local development uses `npx prisma generate` (SQLite); production uses `db:postgres:generate`. Do not mix them in one install.

### Changing the schema
Edit `apps/api/prisma/schema.prisma`, run `npm run db:push -w @cms/api` locally, then `npm run db:postgres:sync -w @cms/api` and create a PostgreSQL migration (`prisma migrate dev --schema prisma/postgres/schema.prisma --name what_changed` against a throwaway PostgreSQL, or `npm run db:postgres:migration:sql` for a full dump). CI fails if the PostgreSQL twin is out of date.

## Keys: environment or the Features & keys screen
Everything except the three items below can be entered by a super admin in **Features & keys** (email, image storage, Expo token, site addresses). Precedence per field: saved there > environment variable > built-in default. So you can deploy with only the essentials and finish setup from the browser, or put everything in the environment and never use the screen.

Always in the environment (never editable in the dashboard): `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`. Optional: `APP_ENCRYPTION_KEY` (a long random string used to encrypt saved secrets; set it before saving any, otherwise `JWT_REFRESH_SECRET` is used and rotating it makes saved secrets unreadable: re-enter them).

## Environment reference (API)
See `apps/api/.env.example` (every variable is documented there). Required in production: `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` (32+ random characters each, different), `CORS_ORIGINS` (the website origin), `PUBLIC_BASE_URL`, `WEB_URL`, `ADMIN_URL`. The API refuses to start with placeholder secrets.

## Email
Set `SMTP_HOST` (and port/user/password/`MAIL_FROM`). Without it, no email is sent. In development the message is written to the Logs tab; in production only "not sent" is logged. Used for: password reset, form notifications, approval requests and decisions.

## Images and storage
Default: local disk (`UPLOAD_DIR`, served at `/uploads`, resized at `/api/v1/img`). Put `/data/uploads` on a persistent volume. For S3, R2 or MinIO set `STORAGE_DRIVER=s3` and the `S3_*` variables; set `S3_PUBLIC_URL` to a CDN domain. In S3 mode originals are served from the bucket/CDN; `/img` can still resize them. **The S3 driver is implemented but was not tested against a real bucket.**

## Mobile app
- Set `EXPO_PUBLIC_API_URL` to the public API URL and build with EAS.
- Push notifications need a real device and an Expo project id (`npx eas init`, then `EXPO_PUBLIC_EAS_PROJECT_ID`). Sending uses Expo's push service (`EXPO_ACCESS_TOKEN` optional). iOS needs an Apple developer account and push credentials configured in EAS. **Registration and sending are tested against a stand-in for Expo's server, not against real devices.**

## Security checklist before going live
- [ ] Secrets are random, unique per environment, and not in git
- [ ] First super admin password changed; two-step sign in turned on for every super admin (Account page)
- [ ] `NEXT_PUBLIC_ADMIN_PATH` is something unguessable
- [ ] HTTPS everywhere; `TRUST_PROXY=1` if behind a reverse proxy (otherwise rate limits see the proxy's IP)
- [ ] `CORS_ORIGINS` lists only your website
- [ ] Email set up in Features & keys (or SMTP_* in the environment) and the "send test email" button succeeded
- [ ] Feature switches reviewed: turn off what you do not use (push, analytics, data sources...)
- [ ] Database backups scheduled and a restore tried
- [ ] `ALLOW_PRIVATE_URLS` left unset (so data sources and webhooks cannot reach your internal network)
- [ ] Grant technical tabs (Data sources, Push, Approvals) only to people who need them

## Animations
No setup or keys are needed. The website adds about 4 KB of script; Lottie (about 150 KB) loads only on pages that contain a Lottie section. Lottie animations must be reachable over https and are fetched by the visitor's browser or phone from the address you enter, so host them somewhere you trust. If a page ever feels slow on old phones, switch the preset to Subtle or Off, or turn the Animations feature off in Features & keys.

## KK Shop
- Run `npm run db:postgres:deploy -w @cms/api` to apply migration `0003_shop` on PostgreSQL.
- Set the SMS gateway in Features & keys before launch. In production a missing gateway makes login return 503 on purpose.
- Order and OTP rate limits are in memory like the other limits (see below).
- Customers poll order status every 8 seconds. Staff board polls too. Expect load to scale with open orders.
## Bookings
- PostgreSQL: apply migrations `0004_custom_data`, `0005_bookings` and `0006_store` (`npm run db:postgres:deploy -w @cms/api`).
- Double-booking protection relies on the database unique index, so it also holds with several API instances.
- No reminders are sent yet. Keep the SMS gateway configured so visitors can sign in.
## Online store
- PostgreSQL: also apply migration `0006_store`.
- Overselling is prevented inside the database transaction (conditional stock decrement), so it holds with several API instances.
## Known limits
- Login lockout, form and event rate limits are in memory: with several API instances each keeps its own counts (use Redis or a gateway rate limiter).
- Dashboard tokens are in localStorage. Cookies would be stronger but need API and dashboard on the same site.
- Preview links, push and the image resize cache assume a single API instance's disk for `.cache`.
- App animations play once per screen visit and stagger the whole section, not item by item. Website page transitions replay on every full page load (navigation uses normal links).
- Language choice on the website is a cookie (no per-language URLs), so search engines index the default language only.
