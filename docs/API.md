# API reference (base `/api/v1`)

Auth header for admin routes: `Authorization: Bearer <accessToken>`.

## Public (no auth, published content only)
| Method | Path | Returns |
|---|---|---|
| GET | `/public/config` | `{ theme, site, screens: [{key,name,icon}] }` (screens with showInNav and published) |
| GET | `/public/screens/:key` | `{ key, name, title, version, background, widgets: [{id,type,props,style,responsive}] }` |

## Auth
| POST | `/auth/login` `{email,password}` | `{accessToken, refreshToken, user}` |
| POST | `/auth/refresh` `{refreshToken}` | same |
| GET | `/auth/me` | current user |

## Access
Admin routes need a signed-in user holding the listed tab permission (`media, master, submissions, screens, forms, layout, theme, datasources, logs, settings`). `GET /auth/me` returns `permissions`. Missing permission gives 403. super_admin holds all.

## Media (`media` tab; the list is also open to screens/layout/master/forms users for the image picker)
- POST `/uploads` multipart `file` (png/jpg/gif/webp, 5 MB, content-checked) returns `{id,url}`. Needs media, screens, layout or master.
- GET `/media?page&pageSize&search`; PATCH `/media/:id` `{alt,originalName}`; DELETE `/media/:id`

## Screens and widgets (roles in brackets; super_admin always allowed)
- GET `/screens`, GET `/screens/:id` (any signed-in)
- POST `/screens` `{key,name,title?}` [admin]; PATCH `/screens/:id` [admin]; DELETE [super_admin]
- POST `/screens/:id/publish` [admin, editor]; POST `/screens/:id/unpublish` [admin]
- GET `/screens/:id/versions`; POST `/screens/:id/rollback/:version` [admin]
- POST `/screens/:id/widgets` `{type,name?}` [admin]; PUT `/screens/:id/widgets/reorder` `{ids}` [admin]
- PATCH `/widgets/:id` `{name?,visible?,props?,style?,responsive?,dataSourceId?}` [admin, editor]
- `PATCH /widgets/:id` with only the `content` tab: body is limited to `{props, visible}`; props are validated against the widget catalog (400 with messages on bad values), merged over existing props, and style/responsive/name/dataSourceId are ignored.
- POST `/widgets/:id/duplicate`, DELETE `/widgets/:id` [admin]

## Forms (admin and super_admin; delete form: super_admin)
- `/forms` GET, POST `{key,name}`; `/forms/:id` GET, PATCH `{name,description,submitLabel,successMessage,enabled,fields}`, DELETE
- Tab `forms`: list/definition/create/edit. Tab `submissions`: GET `/forms/:id/submissions?page&pageSize&status`, PATCH `/forms/:id/submissions/:sid` `{data?,status?(new|read|done),note?}` (data is re-validated), DELETE, GET `/forms/:id/export` (CSV)
- Public: GET `/public/forms/:key` (definition, master choices resolved); POST `/public/forms/:key/submit` (JSON of field values; 400 `{message, errors:{field:message}}`; 429 when rate limited)

## Master data (admin and super_admin; types create/edit/delete: super_admin)
- `/master/types` GET, POST `{key,name}`; `/master/types/:id` GET, PATCH `{name,description,fields,labelField,isPublic}`, DELETE (blocked while in use)
- GET/POST `/master/types/:id/records` (`?page&pageSize&search`), PATCH/DELETE `/master/records/:rid` body `{data,active,sortOrder}`
- GET `/master/lookup/:key` active label values. Public: GET `/public/master/:key` only when the list is marked public.
- Data source with `url: "master:<key>"` feeds widgets from a list.

## Other (super_admin unless noted)
- `/users` GET, POST, PATCH `/:id`, DELETE `/:id`
- `/datasources` GET (any signed-in), POST, PATCH `/:id`, DELETE `/:id`, POST `/:id/test`
- `/settings/:key` (`theme` | `logs` | `site` | `layout`): GET any signed-in, PUT super_admin (merges)
- `/logs?page&pageSize&level&type&search` GET; POST `/logs/cleanup`; DELETE `/logs`
- POST `/uploads` multipart field `file` (png/jpg/gif/webp, 5 MB) [admin, editor] returns `{url}`; files served at `/uploads/*`.

## KK Shop (`/shop`, customer JWT unless noted; `shop` feature must be on, else 404)
- Public: `GET /shop/config`, `/shop/restaurants` (q, cuisine, veg, minRating, sort=rating|eta|cost|distance, lat, lng, page, pageSize), `/shop/restaurants/:slug`, `/shop/search?q=`, `/shop/cuisines`.
- Login: `POST /shop/auth/otp {phone}`, `POST /shop/auth/verify {phone, code, name?}` returns `{token, customer}`.
- Customer: `GET|PATCH /shop/me`, `GET|POST /shop/addresses`, `PATCH|DELETE /shop/addresses/:id`, `POST /shop/quote`, `POST /shop/orders`, `GET /shop/orders`, `GET /shop/orders/:id`, `POST /shop/orders/:id/cancel` (only while `placed`), `POST /shop/logout-all`.
- Staff (`/shop-admin`, staff JWT): `restaurants`, `restaurants/:id/menu`, `categories`, `items`, `cuisines`, `orders`, `orders/:id/status`, `stats`, `customers`. Role `restaurant` sees only its own restaurant (others answer 404).
- Settings: `PUT /settings/commerce` (super admin).
- Amounts are integer paise. Quote and order bodies carry only item ids, quantities and chosen option names.

## Custom data and templates
- Collections (`/data-models`): `GET` list/one need the `records` tab; `POST` (`{key, def}`), `PUT /:key`, `DELETE /:key` are super admin only. `def` has `name`, `pluralName`, `fields[]`, `titleField`, `subtitleField?`, `imageField?`, `publicRead`.
- Records (`/records/:model`, `records` tab): `GET` (q, page, pageSize), `POST {data, published?, sort?}`, `PUT /:id`, `DELETE /:id`. Invalid data answers 400 with `errors` per field.
- Public (no auth, switch `records`): `GET /public/data/:model` (q, page, pageSize, sort=manual|newest|title) and `GET /public/data/:model/:slug`. A missing, switched-off or private collection answers 404.
- Templates (super admin): `GET /templates`, `POST /templates/:key/apply {makeHome?}` returns `{done[], skipped[]}`.

## Visitor accounts and Bookings
- `/account/auth/otp`, `/account/auth/verify`, `GET|PATCH /account/me`, `POST /account/logout-all` (visitor token). Switch `accounts`.
- Public (switch `bookings`): `GET /bookings/services`, `/bookings/services/:idOrSlug`, `/bookings/services/:idOrSlug/slots?date=`.
- Visitor: `POST /bookings {serviceId, startsAt, note?, name?}` (409 if the time is gone or not offered), `GET /bookings/mine`, `POST /bookings/:id/cancel`.
- Staff: `GET|POST /bookings-admin/services`, `PATCH|DELETE /bookings-admin/services/:id` (`services` tab); `GET /bookings-admin/bookings?status&date&serviceId`, `POST /bookings-admin/bookings/:id/status {status, reason?}` (`bookings` tab; cancelling needs a reason).
- `PUT /settings/bookings` (super admin).

## Online store
- Public (switch `store`): `GET /store/config`, `/store/categories`, `/store/products` (q, category, sort=featured|newest|price_asc|price_desc, page, pageSize), `/store/products/:slug` (never exposes exact stock).
- Visitor token: `POST /store/quote {lines:[{productId, qty, choices}]}`, `POST /store/orders {lines, addressId, paymentMethod, note?}`, `GET /store/orders[/:id]`, `POST /store/orders/:id/cancel` (only while `placed`). Addresses: `GET|POST /account/addresses`, `PATCH|DELETE /account/addresses/:id`.
- Staff: `/store-admin/categories`, `/store-admin/products` (`products` tab), `GET /store-admin/orders?status&q`, `POST /store-admin/orders/:id/status {status, reason?, carrier?, trackingCode?}` (`storeOrders` tab; cancel and reject need a reason).
- `PUT /settings/store` (super admin).

## Example
```bash
curl localhost:4000/api/v1/public/screens/home
```


## Animations
- GET `/settings/animations` (any signed-in user) / PUT `/settings/animations` (**super admin only**): `{speed, entrance, duration, delay, distance, easing, staggerMs, hover, pageTransition, carouselTransition, parallax, countUp, typewriter}`; invalid values give 400 with every problem listed. `GET /public/config` returns `animations` and `features.animations`.
- Per section: `style.animation` `{entrance?, duration?, delay?, distance?, easing?, once?, stagger?, hover?, loop?, parallax?, textEffect?, transition?}` on `PATCH /widgets/:id` (technical users only). Invalid values give 400; an empty object removes the override.
- New widget type `lottie` (props `url`, `loop`, `autoplay`, `speed`, `label`).

## Features and keys (super admin only)
- GET `/features` -> `{items:[{key,label,description,group,note,enabled,status:'off'|'ready'|'needs_setup'|'attention',missing:[{integration,field,fieldLabel,reason,required}]}]}`; PUT `/features` `{features:{push:false,...}}` (unknown keys or non-booleans give 400).
- GET `/integrations` (secrets appear only as `isSet`); PUT `/integrations/:email|storage|push|urls` `{values:{field:value}}` (omit = keep, `""` = remove); POST `/integrations/email/test` `{to}` and POST `/integrations/storage/test` -> `{ok,message}` using the SAVED settings.
- GET `/settings/runtime` (any signed-in user) -> `{site (effective), features}`. `GET /public/config` also returns `features` so clients skip calls to features that are off.
- A switched-off feature's routes answer 404 `This feature is turned off`.

## Security and accounts
- POST `/auth/login` `{email,password}` -> `{accessToken,refreshToken,user}` or `{twoFactorRequired:true, challengeToken}` (then POST `/auth/login/2fa` `{challengeToken, code}`; code is a 6-digit TOTP or a recovery code). 5 failures per account+IP (30 per IP) in 15 min give 429.
- POST `/auth/refresh` rotates the refresh token. Reusing an old one revokes every session. POST `/auth/logout` `{refreshToken}`.
- POST `/auth/forgot` `{email}` (always `{ok:true}`), POST `/auth/reset` `{token,password}`, POST `/auth/password` `{currentPassword,newPassword}` (signs out other devices).
- POST `/auth/2fa/setup` -> `{secret,otpauthUrl,qr}`, `/auth/2fa/enable` `{code}` -> `{recoveryCodes}` (shown once), `/auth/2fa/disable` `{password,code}`.

## Publishing workflow
- POST `/screens/:id/publish` (403 when approval is required and the caller is not an approver), POST `/screens/:id/publish-request` `{note}`, GET `/screens/:id/publish-requests`.
- GET `/approvals?status=`, GET `/approvals/:id` (with snapshot), POST `/approvals/:id/approve|reject` `{note}` (tab `approvals`).
- POST `/screens/:id/preview-link` `{hours<=336}` -> `{url,expiresAt}`, DELETE `/screens/:id/preview-links`; public GET `/public/preview/:token?lang=` (no-store).
- Widgets accept `startAt`, `endAt` (ISO or null), `translations` `{lang:{...content}}`; screens accept `translations` `{lang:{name,title}}`. Public routes take `?lang=`.

## Forms notifications, analytics, push
- PATCH `/forms/:id` also takes `notifyEmails`, `webhookUrl`, `webhookSecret` (write-only; responses show `hasWebhookSecret`). POST `/forms/:id/test-notify` -> `{email, webhook}`. Webhook body `{event, form:{key,name}, submittedAt, values}` with `X-CMS-Signature: sha256=<hmac of the raw body>`.
- POST `/public/events` `{type:view|click, platform:web|mobile, screenKey, widgetId?, label?}` (202, 120/min/IP); GET `/analytics/summary?days=7|30|90` (tab `analytics`).
- POST/DELETE `/public/push/register` `{token,platform,lang}`; GET `/push`; POST `/push/send` `{title,body,screenKey?,lang?}` (tab `push`, 5/min/user).
- GET `/img/:uuid.ext?w=320..1920` public resized WebP. Uploads return `{id,url,width,height}`.
