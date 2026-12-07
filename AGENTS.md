# Guide for AI tools and new developers

Read this first, then `docs/ARCHITECTURE.md`.

## Mental model
Screens are data, not code. A **Screen** has ordered **Widgets** (`type`, `props`, `style`, `responsive`, optional `dataSourceId`). Admins edit the draft. **Publish** copies it into an immutable **ScreenVersion**. Clients read only the published version from `/api/v1/public/*`.

## Where things live
- Contract (types, widget catalog, defaults, breakpoints): `packages/shared/src/index.ts`. **Single source of truth.**
- API modules: `apps/api/src/<module>` (auth, users, screens, datasources, settings, logs, public, uploads). DB schema: `apps/api/prisma/schema.prisma`.
- `apps/admin` is **both** the public website and the admin:
  - Public site: `src/app/(site)/` (`page.tsx` = home, `[key]/page.tsx` = other screens), data via `src/lib/site.ts` (server fetch, revalidate 15s).
  - Admin: `src/app/admin-app/*`, served only at `/<NEXT_PUBLIC_ADMIN_PATH>` through `src/middleware.ts` (rewrite). Direct `/admin-app` returns 404. Every admin link must use `adminHref()` from `src/lib/paths.ts`.
  - Forms are generated from `WIDGET_CATALOG`.
  - Web renderer: `components/WidgetPreview.tsx`, used by the editor preview (forced breakpoint) and the public site (`bp="auto"`, CSS media queries in `globals.css`).
- Mobile renderer: `apps/mobile/src/widgets.tsx`. App shell: `apps/mobile/App.tsx`.

## Rules
1. A widget change touches **four** places: catalog (shared), `WidgetPreview` (admin preview + website), mobile `widgets.tsx`, and (rarely) the API's `public.controller.ts`. See `docs/ADDING_A_WIDGET.md`.
2. Unknown widget types must never crash clients: renderers return `null`.
10. Header/footer settings live in the `layout` setting (`LayoutSettings` in shared); components: `apps/admin/src/components/site/SiteHeader.tsx` / `SiteFooter.tsx`; dashboard page `admin-app/(dash)/layout-settings`. Website link targets must go through `lib/links.ts` (`resolveHref` / `safeUrl`) to block `javascript:` URLs. Mobile ignores header/footer except header colors.
9. Never link to the admin path from public pages. Breakpoints (768/1100) are duplicated in `globals.css`; keep them equal to `BREAKPOINTS` in shared.
3. JSON is stored as strings in SQLite. Always use `parseJson`/`toJson` from `apps/api/src/common/json.ts`.
4. Role checks use `@Roles(...)` plus `RolesGuard` (`apps/api/src/common/auth.ts`); `super_admin` always passes. Routes without `@Roles` allow any signed-in user. New admin controllers must add `@UseGuards(JwtAuthGuard, RolesGuard)`.
5. Public endpoints return **published** content only. Never expose drafts, users or logs there.
6. Mutating requests are audit-logged automatically by `AuditInterceptor`. Do not log secrets or passwords.
7. After changing `packages/shared`, run `npm run build:shared`.
8. Changing `schema.prisma`: `npm run db:push -w @cms/api` (dev). For production use `prisma migrate`.

## Animations
- Vocabulary, defaults, validation and `resolveAnimation()` live in `packages/shared/src/animations.ts`. Site defaults are the `animations` setting (super admin only, `settings.controller.ts` OWNER `'super'`); a section's overrides are `style.animation`, validated by `sanitizeAnimation` in `ScreensService.updateWidget` (content-only users cannot change styles, so they cannot change animations). `PublicConfig.animations` + `features.animations` reach the clients; when the feature is off clients render no motion at all.
- Web: keyframes and classes are in `app/globals.css` (block "Animations"). `components/Anim.tsx` wraps a section (entrance on the outer element, loop on an inner one so they never fight over `transform`), `ScrollFx` does parallax, `TextFx` has `CountUp`/`Typewriter`, `LottieBox` the Lottie player (the *light* build: no JavaScript expressions). `ScreenView` applies it for visitors; `AnimatedPreview` for the editor (still until Play).
- To make a NEW section animate well on the web: give its cards `className="cms-card"`, buttons `cms-btn`, hover-zoom images `cms-img`, repeated children `cms-st` + `style={{'--i': index}}` (so stagger works), and background images `cms-px` (parallax). Use `animation-fill-mode: backwards`, never `both`/`forwards`, or hover transforms stop working.
- Hidden-until-revealed content must keep its failsafe (`cms-failsafe`) and the `prefers-reduced-motion` override. Never remove them.
- Mobile: `src/motion.tsx` (`AnimatedItem`, `Parallax`, `Tap`, `CountText`, `TypeText`, `PageTransition`, `useReduceMotion`) uses React Native's `Animated` with the native driver. `ScreenView` wraps each section in `AnimatedItem`; children read their state with `useItem()`. Mobile limits: entrance plays once, items are not staggered individually (the whole section animates), parallax only on hero and banner backgrounds.

## Feature switches and saved keys
- Switchable features and the integrations they need are defined ONCE in `packages/shared/src/features.ts` (`FEATURES`, `INTEGRATIONS`, `TAB_FEATURE`). The Features & keys screen is generated from it. To add a switch: add the key and its `needs`, guard the controller with `@Feature('key')` (`features/feature.guard.ts`, a global guard that answers 404 while off), and gate any non-HTTP behaviour with `FeaturesService.isOn()`.
- `@Feature` runs BEFORE auth and permissions, so a switched-off route answers 404 to everyone, including super admins. Dashboard tabs map to features via `TAB_FEATURE`; `can(me, tab, features)` in `lib/auth.tsx` hides them, and `useRuntime()` / `useFeature()` expose the switches and the effective site settings to components. Call `refresh()` after changing them.
- Turning a feature off must never delete data and must not break data that other features still read (e.g. forms keep resolving master-data choices when "Master data" is off).
- Never read `process.env.SMTP_*`, `S3_*`, `WEB_URL`, `ADMIN_URL`, `PUBLIC_BASE_URL` or `EXPO_ACCESS_TOKEN` directly. Use `IntegrationsService.resolved(key)` / `.url(name)` (saved value > env > default). Secrets are `{enc: ...}` in the `Setting` table (`integration:<key>`), decrypted only server side, and the API only ever reports `isSet`. Key for encryption: `APP_ENCRYPTION_KEY`, else `JWT_REFRESH_SECRET`.
- Email goes through `MailService` and images through `StorageService`; both read the saved settings per use (`reset()` is called on save). Every `MediaFile` records its `storage` so switching drivers never breaks old image URLs.
- Approval is the `approvals` feature now (the old `site.requireApproval` is only honoured until the Features screen is first saved).

## Cross-cutting rules for the newer features
- **Publishing**: `ScreensService.snapshotOf()` builds the frozen copy, `publishSnapshot()` writes a version. Approvals publish the snapshot stored in `PublishRequest`, never the live draft. `PublicScreenService.render()` is the ONLY place that turns a snapshot (or draft) into the public shape: schedule filter, language merge, data sources, form definitions. Add new per-widget public behavior there.
- **Scheduling** uses `Widget.startAt/endAt` (UTC) and `inSchedule()` in shared; evaluated per request, public responses are cached 15-30s.
- **Languages**: `site.languages` (first = default). Widget `translations` is `{lang: contentProps}` validated by `sanitizeTranslations` (same field whitelist as content editing). Clients pass `?lang=`; the website keeps the choice in a `lang` cookie.
- **Auth**: `AuthService` owns lockout (in-memory limiters), `RefreshSession` rotation + reuse detection, `User.tokenVersion` (bump = invalidate all access/refresh tokens), TOTP (secret AES-GCM encrypted with a key derived from JWT_REFRESH_SECRET: rotating that secret locks out 2FA users), password reset (hashed, single-use, 1h). Tokens still live in localStorage in the dashboard; moving to httpOnly cookies needs the API and admin on the same site plus CSRF protection.
- **Outgoing HTTP to admin-entered URLs** must use `safeFetch`/`assertSafeUrl` (`common/safe-url.ts`). Never call `fetch` on such URLs directly.
- **Mail**: `MailService.send()` (SMTP when `SMTP_HOST` set, otherwise logged in dev). Anything user-triggered must not reveal whether an account exists.
- **Images**: `StorageService.driver` (local or S3). Uploads go through `UploadsController` (verify, re-encode, record in `MediaFile`). Public pages should use `<Pic>` (web) / `optimizeImage` (mobile) so uploads are served resized.
- **Analytics** are anonymous counters in `AnalyticsDaily`. Do not add identifiers. The web `Tracker` finds taps via `data-track` anchors rendered by `WidgetPreview.link()`.
- **Database portability**: `schema.prisma` (SQLite) is the source of truth. Run `npm run db:postgres:sync -w @cms/api` after any schema change (CI fails if `prisma/postgres/schema.prisma` is stale) and add a migration under `prisma/postgres/migrations`. Use `contains()` from `common/db.ts` for text search so it works on both databases.
- **Tests** live in `apps/api/test`. A new endpoint needs a test for its permission rule at minimum. `test/helpers.ts` has `boot`, `makeUser`, `makeScreen`.

## Access control (tab permissions)
- Permission keys and defaults: `packages/shared/src/permissions.ts`. `users.permissions` is a JSON array; `null` = role defaults. `effectivePermissions()` is the only place that resolves it. The JWT strategy loads it on every request, so changes apply immediately.
- API: `@Perm('a','b')` (any-of) from `common/auth.ts`, checked by `RolesGuard`; `@Roles()` and `@Perm()` must BOTH pass when present. `@Perm()` with no keys = any signed-in user. Class-level `@Perm` is overridden per method. Settings writes check the owning tab inside `settings.controller.ts`.
- Admin UI: `components/Shell.tsx` builds the menu and blocks routes from the same permission map; `can(me, key)` in `lib/auth.tsx`. When adding a tab: add the key in shared, guard its controller, add it to `Shell` SECTIONS, the dashboard cards and the users page (automatic from `PERMISSION_INFO`).
- `users` management and master list definitions are super_admin only on purpose (privilege escalation / schema changes).
- Page content tab (`content` permission): `admin-app/(dash)/content/*` is the simple editor. The API enforces its limits: `PATCH /widgets/:id` from a user WITHOUT the `screens` tab only accepts `props` (run through `sanitizeContentProps` in `packages/shared/src/content.ts`, which keeps catalog content fields only and validates types/links) and `visible`; everything else is ignored. When you add a widget field, it becomes content-editable automatically unless it is a data-mapping key or a `form` field (`CONTENT_HIDDEN_FIELDS`).
- Analytics, Approvals and Push are tabs too (`analytics`, `approvals`, `push`).
- Media: every `POST /uploads` creates a `MediaFile`; `/media` lists, renames, deletes. Uploads are verified by magic bytes.

## Forms and master data
- Field schema and validation: `packages/shared/src/forms.ts` (`FormFieldDef`, `validateSubmission`, `checkFormFields`). The SAME validator runs in the API (authoritative), website and mobile. Add new field rules there only.
- Forms API: `apps/api/src/forms` (admin, role admin+, editors excluded because submissions hold personal data) and `public/public-forms.controller.ts` (GET definition, POST submit with validation, honeypot `_hp`, 5 per minute per IP+form in memory).
- Submissions store only configured fields, no IP or user agent. CSV export neutralises spreadsheet formulas.
- A published screen's Form widget gets the LIVE form definition embedded in `props.form` by `public.controller.ts` (forms are not versioned with screens). Disabled forms are removed from the screen.
- Master data: `apps/api/src/master`. Types (schema) = super_admin only, records = admin+. `MasterService.resolveFields()` fills `options` for fields with `masterKey` at read time; use it anywhere you validate or serve a form. Data source URL `master:<key>` reads records directly (`DataSourcesService`). `isPublic` lists are readable at `/public/master/:key`.
- Master labels (the `labelField`) are the stored choice values, so they are unique per list. A list cannot be deleted while a form, another list or a data source uses it.
- Web renderer: `apps/admin/src/components/FormWidget.tsx` (also exports `DynamicFields`, reused by the master record editor). Mobile: `apps/mobile/src/FormWidget.tsx`. Builder UI: `components/FieldBuilder.tsx`.

## Platform: modules, custom data, templates
- **Modules**: `packages/shared/src/modules.ts` is the registry (feature switch, dashboard tabs, widgets, reserved website page names). The core derives `TAB_FEATURE`, `WIDGET_FEATURE` and `RESERVED_SCREEN_KEYS` from it. Do not hard-code a module's names in core files.
- **Widget providers**: modules call `WidgetProviders.register(types, fn)` (`apps/api/src/platform/widget-providers.ts`). `PublicScreenService` asks the registry; `null` drops the widget. A module's widgets are also dropped when its switch is off.
- **Custom data** (`records` module): `packages/shared/src/records.ts` (field types, `sanitizeModelDef`, `validateRecord`, shared with the dashboard), `apps/api/src/records/`, dashboard `data/`, website `/d/<model>[/<slug>]`, widget `dataList`, mobile `src/records.tsx`. Public API `/public/data/...` returns only published records of enabled, public collections.
- **Templates**: `apps/api/src/platform/templates.ts` (definitions) and `templates.service.ts` (idempotent apply). Add a template by adding an entry; `templates.spec.ts` validates every definition.
- Master data (small lookup lists for forms) and custom data (content collections with pages) are separate on purpose.
- Full guide: docs/MODULES.md.

## Visitor accounts and Bookings
- `apps/api/src/accounts/` is the shared visitor sign-in (`CustomerGuard`, `CurrentCustomer`, `/account/*`). Do not add a new login for a module; use these.
- `apps/api/src/bookings/` + `packages/shared/src/bookings.ts` (slot maths, settings, status flow; pure and tested). Seats under the `(serviceId, startsAt, seat)` unique index are what prevents double booking; cancelling sets `seat` to null. Do not replace this with a count-then-insert check.
- Website: `AccountProvider` (`components/account/`) holds the visitor; `ShopProvider` reads it. API helpers: `lib/account-api.ts` (`accountApi`, `bookingsApi`, `callAsVisitor`).
- Mobile has no booking screens yet; the `bookableServices` widget is simply not drawn in the app.

## Online store and mobile accounts
- Store: `packages/shared/src/store.ts` (settings, totals, status flow), `apps/api/src/store/`, dashboard `products`, `store-orders`, `store-settings`, website `/store/*` with `components/store/StoreProvider` (cart in `localStorage`). Stock moves only inside `$transaction` blocks in `store.service.ts` (take on place, return on cancel or reject, once); keep it that way.
- Addresses are shared: `apps/api/src/accounts/addresses.service.ts` backs `/account/addresses` and `/shop/addresses`.
- Mobile: `apps/mobile/src/account.tsx` (`AccountProvider`, `callAsVisitor`, `accountApi`, `bookingsApi`) is the one place for the signed-in visitor; the shop store reads it. Booking screens: `src/booking/screens.tsx`. App-level links: `shop:*` (needs the shop on) and `book:<slug>` (needs bookings on).
- Hooks in `App.tsx` must all run before the early `return` that waits for the config. A hook after it crashes the app when the config arrives ("rendered more hooks").
- Not in the app yet: online store screens (the `products` section is not drawn there).

## KK Shop
- **Code**: `packages/shared/src/shop.ts` (money, quote maths, hours, order state machine, DTOs), `apps/api/src/shop/` (auth, catalog, orders, admin), admin pages `orders|menu|restaurants|customers|shop-settings`, storefront in `apps/admin/src/app/(site)/` + `components/shop/`, mobile in `apps/mobile/src/shop/`.
- **Money is integer paise.** Use `formatMoney`. Prices are always recomputed on the server (`computeQuote`/`priceLine`); never trust client prices.
- **Payments**: `PAYMENT_METHODS` in shared lists methods. Only `cod` has `implemented:true`; the server rejects others even if switched on. See docs/SHOP.md to add one.
- **Customers** use a separate JWT (`typ:'cust'`). Staff and customer tokens are not interchangeable. Restaurant staff are fenced to `User.restaurantId`.
- **Reserved screen keys** (`RESERVED_SCREEN_KEYS`) are storefront routes; CMS screens cannot use them.
- **Links**: in actions use `shop:restaurants?cuisine=Pizza`, `shop:restaurant/<slug>`, `shop:cart|orders|account|search`. The website maps them to URLs (`lib/links.ts`), the app parses them (`shop/chrome.tsx`).
- Widgets `restaurants` and `cuisines` are filled server-side in `PublicScreenService`. They are dropped when the shop feature is off.
- Postgres: edit `schema.prisma`, then `npm run db:postgres:sync -w @cms/api`.
- Deferred: delivery partners, live tracking/maps, reviews, coupons, push on order status, online payments.

## Commands
`npm run typecheck` · `npm run build` · `npm run dev:api` · `npm run dev:admin` · `npm run dev:mobile` · `npm run db:setup`

## Known limitations / ideas
- Widget list reorder uses up/down buttons, not drag and drop.
- Access tokens live in `localStorage` in the admin; move to httpOnly cookies for stricter security.
- Data sources fetch arbitrary URLs from the server (SSRF risk). Only super_admin can create them. Add an allowlist before multi-tenant use.
- Uploads are stored on local disk (`apps/api/uploads`); use object storage in production.
- No automated tests yet. Add e2e tests for auth/roles and publish/rollback first.
- Mobile has no tests, deep linking or push; `navigate` actions switch tabs by screen key.
