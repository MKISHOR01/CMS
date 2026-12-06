# Architecture

```
Admin (Next.js) ──JWT──▶ API (NestJS) ◀──public JSON── Mobile (RN) / any web client
                          │
                    Prisma ▶ SQLite / PostgreSQL
                          └▶ fetches external JSON "data sources" for widgets
```

## Website and admin in one Next.js app
- `/` renders the screen named by `site.homeScreenKey` (default `home`), falling back to the first nav screen. `/<key>` renders other published screens; `/<homeKey>` redirects to `/`. Unpublished or unknown keys give 404.
- Pages are server components that fetch `GET /public/*` with `revalidate: 15`, so they are SEO-friendly and update within ~15s of publishing.
- Header navigation comes from screens with `showInNav`. Theme and site name come from `/public/config`.
- Real responsiveness on the website uses CSS media queries: `WidgetPreview` (`bp="auto"`) emits `--h-m/t/d` and `--c-m/t/d` variables and `hide-m/t/d` classes handled in `globals.css`. In the admin editor the breakpoint is forced instead.
- The admin is hidden: `middleware.ts` rewrites `/<NEXT_PUBLIC_ADMIN_PATH>/*` to `/admin-app/*` and 404s direct `/admin-app/*`. Admin pages send `noindex`. This is obscurity on top of real auth (JWT + roles), not a substitute for it.

## Data model (`apps/api/prisma/schema.prisma`)
- **User**: email, passwordHash (bcrypt), role, active.
- **Screen**: `key` (unique, used by clients), name, title, background, showInNav/navIcon/navOrder, `publishedVersion`.
- **Widget**: screenId, type, name, order, visible, `props`/`style`/`responsive` (JSON strings), dataSourceId.
- **ScreenVersion**: immutable snapshot at publish. `snapshot.widgets` = visible widgets served publicly; `snapshot.editor` = all widgets, used for rollback.
- **DataSource**: url, method, headers, `dataPath` (dot path to the array), `ttlSeconds` (in-memory cache).
- **Setting**: key/value JSON. Keys: `theme`, `logs`, `site` (`siteName`, `homeScreenKey`, `contentWidth`, `maxWidth`, `pagePadding`), `layout` (`header`, `footer`; merged one level deep with defaults so new fields reach old databases).
- **Log**: level, type (audit, request, system), action, userEmail, message, meta.

- **Form** (key, fields JSON, submitLabel, successMessage, enabled) and **FormSubmission** (JSON of validated values).
- **MasterType** (key, fields JSON, labelField, isPublic) and **MasterRecord** (JSON data, sortOrder, active).

- **PublishRequest** (frozen snapshot + status), **PreviewToken**, **RefreshSession**, **PasswordReset**, **AnalyticsDaily** (counters), **DeviceToken**/**PushMessage**, **MediaFile** (dimensions, size).
- `Widget.startAt/endAt/translations`, `Screen.translations`, `Form.notifyEmails/webhookUrl/webhookSecret`, `User.tokenVersion/totp*`.

## Flows
- **Edit**: admin PATCHes widgets (draft). Nothing public changes.
- **Publish**: `ScreensService.publish` writes version N+1 and sets `Screen.publishedVersion`.
- **Rollback**: loads a version's `editor` snapshot back into draft widgets. It does not publish.
- **Client read**: `GET /public/config` (theme + nav) and `GET /public/screens/:key`. For widgets with a `dataSourceId`, the server fetches the source, maps rows using `titleKey/subtitleKey/imageKey` and writes them to `props.items`. Failed fetches fall back to cached rows or the widget's own items.
- **Public render**: snapshot -> `PublicScreenService.render()` -> drop widgets outside their schedule -> merge language overrides -> fill data-source items -> embed live form definitions -> JSON.
- **Approval**: writer `POST /screens/:id/publish-request` (snapshot stored) -> approver `POST /approvals/:id/approve` publishes that snapshot as the next version.
- **Preview**: `POST /screens/:id/preview-link` -> token -> `GET /public/preview/:token` renders the current draft (no cache) -> website route `/preview/[token]`.
- **Images**: upload -> verify magic bytes -> sharp re-encode (strips metadata, max 2560px) -> storage driver -> `/img/:file?w=` resizes to WebP on demand and caches.
- **Form submit**: client validates with `validateSubmission`, POSTs to `/public/forms/:key/submit`; the API resolves master choices, validates again and stores only configured fields.
- **Master data use**: a field with `masterKey` takes choices from the list's active records at read time; a data source `master:<key>` returns records to widgets.
- **Responsive**: `breakpointFor(width)`: mobile < 768, tablet < 1100, desktop otherwise. Each widget's `responsive[bp]` can hide it or override `height`/`columns`.
- **Theme**: `Theme` object from settings, used by every renderer.
- **Auth**: access token 15 min, refresh token 7 days. The admin's `lib/api.ts` refreshes once on 401.
- **Logs**: `AuditInterceptor` records mutating requests; `AllExceptionsFilter` records 5xx errors; `LogsService` filters by `minLevel` and prunes by `retentionDays` daily. Page size default and options come from `logs` settings.

## KK Shop
The shop is a module on top of the CMS, not a separate app. The home page is a normal CMS screen that includes `restaurants` and `cuisines` widgets. Other pages (restaurant, cart, orders) are fixed routes in the website and fixed screens in the mobile app, both calling `/api/v1/shop`. Order totals come from one function in `@cms/shared` used by quote and order placement. Orders store snapshots of items and address, so later menu edits never change past orders. Status changes use a compare-and-set update so two staff cannot both move one order. Details: docs/SHOP.md.
## Admin responsiveness
Tailwind breakpoints: sidebar becomes a drawer below `lg`; tables scroll horizontally; the screen editor stacks three panes below `xl`. Dark mode is class-based, toggled in the header.
