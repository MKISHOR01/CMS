# CMS: server-driven screens for web and mobile

Super admins build app screens from the admin dashboard. Mobile (React Native) and any web client render them from a public JSON API. No app release is needed to change a banner, carousel, color or layout.

| Part | Path | Stack |
|---|---|---|
| API | `apps/api` | NestJS 10, Prisma 5, SQLite (dev) / PostgreSQL (prod), JWT |
| Website + admin dashboard | `apps/admin` | Next.js 14 (App Router), Tailwind 3. Public site at `/`, hidden admin at `/<NEXT_PUBLIC_ADMIN_PATH>` |
| Mobile app | `apps/mobile` | React Native via Expo SDK 51 |
| Shared contract | `packages/shared` | TypeScript: widget catalog, types, theme defaults |

## Quick start

```bash
npm install
cp apps/api/.env.example apps/api/.env          # edit secrets
cp apps/admin/.env.example apps/admin/.env.local
npm run build:shared
npm run db:setup                                 # creates DB + super admin + sample "home" screen
npm run dev:api                                  # http://localhost:4000/api/v1
npm run dev:admin                                # website: http://localhost:3000   admin: http://localhost:3000/cms-admin
cd apps/mobile && npm install --no-workspaces --legacy-peer-deps && cp .env.example .env && npx expo start
```

The website renders the published `home` screen at `/` and any other published screen at `/<screen-key>`. The admin login is **not linked anywhere** on the site. Open it by URL: `/cms-admin` by default. Change the secret path with `NEXT_PUBLIC_ADMIN_PATH` in `apps/admin/.env.local` (rebuild required). The folder `/admin-app` is not reachable directly (404).

Default login: `super@cms.local` / `ChangeMe123!` (change via `SEED_SUPERADMIN_*` in `apps/api/.env` before seeding).

Mobile API URL (`apps/mobile/.env`): iOS simulator `http://localhost:4000/api/v1`, Android emulator `http://10.0.2.2:4000/api/v1`, physical device `http://<your-LAN-IP>:4000/api/v1`.
After editing `packages/shared/src`, run `npm run build:shared` (the API and admin consume the built `dist`; mobile reads the source).

## What can be controlled from the dashboard

- **Screens**: create, order in the app navigation, show or hide in nav, background color.
- **Widgets** (23 types): banner, hero, carousel, text, image, button, grid, list, spacer, divider, call to action, image + text, features, testimonials, FAQ, stats, pricing, gallery, card rail, video, embed, alert, chips. Add, reorder, duplicate, hide, delete, edit content.
- **Media library**: drag-and-drop upload, descriptions, reuse through "Choose from library" on every image field. Files are checked by content, not just extension.
- **Forms**: build forms (text, email, phone, number, long text, dropdown, radio, checkbox, date) with required, length, range, pattern and custom messages. Add one to any screen with the Form widget. Submissions are saved to the database. A separate Form entries tab lets non-technical users view, update, status-track and export them. Same validation runs in the browser, the app and the API.
- **Master data**: super admin defines reusable lists (fields + label field); admins add and edit the records. Use a list as the choices of a dropdown/radio field, or as a data source for carousel, grid, list, gallery and card rail. Optional public read API.
- **Header and footer** (website): logo, auto or custom menu, call-to-action button, sticky, colors; footer text, link columns, social links, copyright. Dashboard: Header & footer.
- **Layout**: full-width or contained website (Settings > Website), per-widget full width (edge to edge) and max width.
- **Style per widget**: colors, padding, margin, radius, height.
- **Responsive per widget**: visibility, height and grid columns for mobile, tablet and desktop.
- **Dynamic data**: attach a registered JSON API (data source) to carousel, grid or list.
- **Theme**: colors, radius, spacing, font, applied app-wide.
- **Website**: the same screens render on the web (server-rendered, refreshed within ~15s of publishing). Site name and home screen key are set under Settings > Website.
- **Draft, publish, versions, rollback** per screen.
- **Users and roles**: super_admin, admin, editor.
- **Logs**: audit and system logs with configurable page size, level, retention and request logging.

## Production-grade features

| Area | What you get |
|---|---|
| **Scheduling** | Any section can have a "show from / hide after" time. Applied when visitors load the page, so no republish is needed. |
| **Languages** | Settings > Languages. Translate each section's content and each page's name/title; visitors get a language switcher (website) or chips (app). Blank translations fall back to the main language. Right-to-left languages flip the layout. |
| **Draft preview links** | A private, expiring, revocable link to the unpublished draft (web). Not indexed, not cached, not counted in analytics. |
| **Approvals** | Settings > "Require approval". Writers send a publish request; an approver (or super admin) approves exactly the snapshot they previewed. Email on request and decision. |
| **Form notifications** | Per form: email up to 5 people and/or call a signed webhook (HMAC SHA-256). "Send a test" button. Failures are logged and never lose the entry. |
| **Analytics** | Page views, taps per item, form entries, web vs app. Counters only: no IP, user or device ids. |
| **Images** | Uploads are verified, stripped of camera/GPS data, scaled to 2560px, listed in the library. Pages receive resized WebP (`/img/<file>?w=`) with `srcset`. Optional S3/R2/MinIO storage + CDN. |
| **Push notifications** | The app registers its Expo token; a tab lets people with access message everyone or one language, optionally opening a page. Dead tokens are removed automatically. |
| **Security** | Login lockout, rotating refresh tokens with theft detection, sign-out-everywhere on password change, password reset by email, TOTP two-step sign in with recovery codes, security headers, SSRF guard, refuses to start in production with placeholder secrets. |
| **Operations** | 100+ automated tests, PostgreSQL schema and migration, Dockerfiles + compose, GitHub Actions CI. |

## Who can do what

A **super admin** can open everything. Everyone else only sees the tabs a super admin granted them (Users & access > Tab access). The API enforces this, not just the menu, and a change applies immediately.

| Tab | Kind | Notes |
|---|---|---|
| Analytics | Content | Page views, taps, form results |
| Page content | Content | Change text, images and carousel slides on existing pages, show/hide sections, save and publish. Cannot change styles, data sources or structure. |
| Media library | Content | Upload, describe, delete images. Every upload is listed here and reusable from any image field. |
| Master data | Content | Add, edit, reorder, deactivate records. Defining a list's fields stays super admin only. |
| Form entries | Content | View, update values, set status (new/read/done), add notes, export CSV, delete |
| Screens | Technical | Edit screen content and publish. Adding or removing widgets needs the **admin** role. |
| Form builder | Technical | Create forms, fields and validation |
| Header & footer, Theme & colors | Technical | Website look |
| Approvals | Technical | Review and approve publish requests |
| Push notifications | Technical | Message every installed app. Grant with care |
| Data sources | Technical | Lets the server fetch any URL they enter: grant with care |
| Logs, Site settings | Technical | |
| Users & access | Super admin only | Not grantable, otherwise a user could make themselves super admin |

New **admin** users start with Page content, Media library, Master data and Form entries only. New **editor** users start with Screens. Existing users keep these defaults until a super admin edits their access.

## Tests

```bash
npm test     # builds shared, then runs the API end-to-end suite against a throwaway database
```
Covers login limits, token rotation, password reset, two-step login, the permission matrix, content-only limits, scheduling, languages, previews, approvals, forms, webhooks/email, master data, image processing, analytics, push and the shared validators.

## Docs

- [AGENTS.md](AGENTS.md): start here if you are an AI tool or new developer.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [docs/API.md](docs/API.md)
- [docs/ADDING_A_WIDGET.md](docs/ADDING_A_WIDGET.md)
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): PostgreSQL, Docker, email, S3, push, security checklist

## Verified

`npm run typecheck` passes; `npm run build` builds shared, API and admin; `expo export` bundles the mobile app.
