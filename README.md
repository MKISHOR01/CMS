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

## Animations (super admin)

A full motion system for the website and the mobile app, controlled from **Animations** (super admin only) and switched on or off in Features & keys.

| Kind | Options |
|---|---|
| **Entrance** (when a section scrolls into view) | fade, slide up / down / left / right, zoom in / out, flip, rotate, bounce, blur. Duration, delay, distance, feel (easing), play once or every time |
| **Stagger** | grids, lists, features, pricing, gallery, stats and chips animate item by item |
| **Hover / press** | lift, zoom, glow, brighten, tilt on cards, buttons and images (press-shrink in the app) |
| **Keeps moving** | pulse, float, shake, wiggle, glow |
| **Scroll** | image parallax; numbers in Stats count up; heading text types itself out |
| **Carousel** | slide, fade, zoom or flip, with swipe |
| **Pages** | fade or slide when moving between pages |
| **Lottie** | a new "Animated illustration" section plays any `.json` Lottie animation |

- **Site-wide defaults** on the Animations screen: presets (Off, Subtle, Normal, Expressive), an overall speed dial and a live preview with Replay.
- **Per section**: the Animation tab in the screen editor overrides any default for that one section, with a Play button. Anything left on "Site default" follows the site-wide setting.
- **Accessibility**: visitors with "reduce motion" turned on get no animation, on the web and in the app. This cannot be switched off.
- **Safety**: content is only hidden before it scrolls into view when JavaScript runs, and a 2.5 second failsafe reveals it anyway.
- **Dashboard**: modals, the mobile menu and page changes ease in. Only super admins change the site-wide defaults. Technical users (Screens tab) can set a section's own animation; content-only users cannot.

## Features & keys (super admin)

One screen, **Features & keys**, controls the optional parts of the system. It is for super admins only and is not a grantable tab.

- **Switches**: scheduling, languages, approvals, preview links, forms, form alerts, master data, data sources, analytics, push, two-step sign in, password reset. Turning one off hides its tab, removes it from the site and the app, and makes its API answer "turned off". **Your data is never deleted**, and turning it back on restores everything.
- **Status**: each feature shows *On*, *Off*, *On · setup recommended* or *Needs setup*, and lists exactly which key is missing and why (for example, password reset needs an email server, preview links need your real website address).
- **Keys and connections**: email (SMTP), image storage (local disk or S3/R2/MinIO), the Expo push token, and the site addresses. Secrets are encrypted in the database and can never be viewed again, only replaced or removed. There are "send a test email" and "test storage" buttons that report the real error text.
- **Where a value comes from**: a value saved here wins over the server's environment variable, which wins over the built-in default. Each field shows which one is in use. Changes apply immediately; nothing restarts.
- **Deliberately not editable here**: the database address and the two JWT signing secrets stay in the server environment, so a stolen dashboard session can never read or change the keys that protect every sign-in.

## Production-grade features

| Area | What you get |
|---|---|
| **Animations** | See the section above. 12 entrance/hover/loop effects, parallax, count-up, typewriter, carousel and page transitions, Lottie, all with a super admin switch and defaults. |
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

## One platform, many kinds of apps
This is a general platform, not a food app. The core (screens, widgets, forms, media, themes, languages, roles, analytics, push) works for any site or app. On top of it:
- **Starter templates** (Starter templates in the dashboard): Blog/news, Business directory, Courses, Food delivery. One click adds the modules, collections, sample content and pages. It never changes or deletes what you already have.
- **Custom data**: define your own collections (courses, listings, products, events ...) with no code. They get list and detail pages on the website, a "Data list" section for any screen, and a public API.
- **Modules** for behaviour that needs code (food ordering is one). Each is switched on or off in Features & keys. See [docs/MODULES.md](docs/MODULES.md) to add one.

**Bookings** (new): appointments, classes, tables. Switch it on in Features & keys, or apply the "Appointments" starter. See [docs/MODULES.md](docs/MODULES.md#bookings-module).

**Online store** (new): products, cart, cash-on-delivery checkout, stock and order tracking for any goods. Switch it on in Features & keys, or apply the "Online store" starter. See [docs/MODULES.md](docs/MODULES.md#online-store-module-commerce). **Bookings** now also work in the mobile app.

## KK Shop (food ordering)
A Swiggy-style marketplace built on the CMS: restaurants, menus with options, cart, checkout, order tracking, in the website and the mobile app. Brand "KK Shop", currency ₹, **cash on delivery only**.
```bash
npm run db:push -w @cms/api        # creates the shop tables
npm run db:seed:shop -w @cms/api   # demo cuisines, 8 restaurants, a restaurant login, a KK Shop home page
```
- **Customers** log in with a phone number and a 6-digit code. Set the SMS gateway in Features & keys, "SMS gateway" (URL, auth header, body template). Without it the code is written to Logs in development (message `sms.not_sent`) and login returns 503 in production.
- **Restaurant staff** get the `restaurant` role. The Users page links them to one restaurant. They see only Orders and Menu, for that restaurant.
- **Super admin** controls shop settings (delivery fees, tax, tips, COD cap, timezone) in Shop settings, and the on/off switch in Features & keys ("Shop").
- The seed switches the home page to the new `kk-home` screen, sets the site name to "KK Shop" and the primary colour to orange. The previous values are saved in the `shopSeed` setting. To go back: Site settings, set the home screen to `home`.
- Demo logins: restaurant `biryani@kkshop.local` / `ChangeMe123!` (change it). Super admin is unchanged.
- Not built yet: online payments, delivery-partner app, live map tracking, reviews, coupons, customer push on status change. See AGENTS.md "KK Shop".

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
- [docs/MODULES.md](docs/MODULES.md): how the platform is organised and how to add a module or a collection
- [docs/SHOP.md](docs/SHOP.md): KK Shop rules, API and how to add a payment gateway
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): PostgreSQL, Docker, email, S3, push, security checklist

## Verified

`npm run typecheck` passes; `npm run build` builds shared, API and admin; `expo export` bundles the mobile app.
