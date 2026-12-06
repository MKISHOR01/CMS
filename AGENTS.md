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

## Commands
`npm run typecheck` · `npm run build` · `npm run dev:api` · `npm run dev:admin` · `npm run dev:mobile` · `npm run db:setup`

## Known limitations / ideas
- Widget list reorder uses up/down buttons, not drag and drop.
- Access tokens live in `localStorage` in the admin; move to httpOnly cookies for stricter security.
- Data sources fetch arbitrary URLs from the server (SSRF risk). Only super_admin can create them. Add an allowlist before multi-tenant use.
- Uploads are stored on local disk (`apps/api/uploads`); use object storage in production.
- No automated tests yet. Add e2e tests for auth/roles and publish/rollback first.
- Mobile has no tests, deep linking or push; `navigate` actions switch tabs by screen key.
