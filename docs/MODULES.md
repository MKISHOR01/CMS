# Platform and modules

The CMS core (screens, widgets, forms, master data, media, themes, languages, roles, analytics, push) knows nothing about any one kind of app. Kinds of apps are **modules** layered on top, or **collections** that the super admin defines without code.

## Three ways to build an app
1. **Custom data (no code).** Features & keys must have "Custom data" on. In Custom data the super admin defines a collection (fields, which field is the title/subtitle/picture). Staff with the `records` tab add records. Public collections get `/d/<key>` (list with search and paging) and `/d/<key>/<slug>` (detail) on the website, and a **Data list** section for any screen (web and app). The public API is `GET /public/data/<key>[/<slug>]`.
2. **Starter templates.** Starter templates (super admin) applies a ready-made set: Blog/news, Business directory, Courses, Food delivery. Applying only adds missing pieces. Tick "Make it the website home page" to switch the home page.
3. **A code module** for behaviour that data alone cannot express (carts, payments, bookings, workflows). See below.

## What a collection can and cannot do
- Field types: short text, long text, number, yes/no, choice list, date, email, web link, picture.
- Published records are public. Do not store secrets in a public collection. Turn "Visitors can see published records" off for dashboard-only data.
- Slugs (page addresses) are made from the title once and do not change when you rename a record, so links keep working.
- Not included yet: relations between collections, per-record permissions, visitor sign-in on records, orders/payments (use a code module).

## Visitor accounts (shared by modules)
Visitors sign in with a phone number and a one-time code (`apps/api/src/accounts/`). Routes: `POST /account/auth/otp`, `POST /account/auth/verify`, `GET|PATCH /account/me`, `POST /account/logout-all`; switch "Visitor accounts". Modules protect their routes with `@UseGuards(CustomerGuard)` and read the visitor with `@CurrentCustomer()`. Staff tokens never work here and visitor tokens never work on staff routes. The code SMS names the site (Settings, site name). On the website one `AccountProvider` holds the signed-in visitor for every module. The food-ordering routes under `/shop/auth` still work, but the website and the mobile app now both sign in through `/account/*`. Saved addresses are shared too: `/account/addresses` (the shop's `/shop/addresses` is the same data).

## Bookings module
Appointments, classes, tables, rentals. The super admin sets rules (minimum notice, days ahead, cancel notice, automatic confirmation, time zone) in Bookable services; staff with the `services` tab define services (length, price, people per slot, weekly hours); staff with the `bookings` tab confirm, cancel (with a reason), complete or mark no-shows.
- Slots start at opening time and repeat every `length` minutes. A weekly range must end the same day (overnight ranges are ignored).
- Double booking is blocked by the database: each booking takes a numbered seat (1..people per slot) under a unique index, and a cancelled booking frees its seat. Parallel requests cannot oversell.
- Customers can cancel until the "cancel notice" before the start. Staff can cancel any open booking.
- Public API: `GET /bookings/services[/:id]`, `GET /bookings/services/:id/slots?date=YYYY-MM-DD`; signed-in visitor: `POST /bookings`, `GET /bookings/mine`, `POST /bookings/:id/cancel`; staff: `/bookings-admin/services`, `/bookings-admin/bookings`, `POST /bookings-admin/bookings/:id/status`.
- Website: `/book`, `/book/<service>`, `/my-bookings`, and the "Bookable services" section.
- Mobile app: a "Bookable services" section opens the service, the visitor picks a day and a time, signs in if needed, and confirms. "My bookings" is behind the 🧾 button in the header (and the account button on sites without the shop).
- Not included yet: payments for bookings, reminders (SMS/email/push), staff calendars (who does the service), recurring bookings.

## Online store module (Commerce)
A general store for any goods: products with pictures, categories, price and "was" price, optional stock counting, choice groups (size, colour, extras), a browser-side cart, checkout with a saved address, cash on delivery, and order tracking. It is separate from food ordering (own tables, own pages); both use the same price-with-choices rule (`priceLine`) and payment registry (`PAYMENT_METHODS`).
- Staff: `products` tab (products and categories), `storeOrders` tab (confirm, pack, ship with courier and tracking number, deliver, reject or cancel with a reason). Super admin: Store settings (tax, shipping fee, free-shipping amount, minimum order, cash-on-delivery limit, per-item limit, open orders per customer).
- Prices and totals come only from the database; the browser sends product ids, quantities and chosen option names. Stock is taken in the same database transaction that creates the order, so two shoppers cannot buy the last item. Cancelling or rejecting returns the stock once. Past orders keep their own copy of items and address, so editing or deleting a product never changes them.
- Website: `/store` (search, categories, sorting, paging), `/store/<product>`, `/store/cart`, `/store/orders[/<id>]`, and the "Products" section for any page. API: `/store/*` (public and visitor) and `/store-admin/*` (staff).
- **Adding a payment gateway later** is the same as for food ordering: write the adapter, set `implemented: true` in `PAYMENT_METHODS`, add the signed webhook that marks `paymentStatus: paid`. `placeOrder` in `store.service.ts` is where a gateway order would be created.
- Not included yet: discount codes, product reviews, inventory per option (stock is per product), returns and refunds, tax rules per product, the mobile app screens.

## Adding a code module
1. **Register it** in `packages/shared/src/modules.ts`: `key` (also a new entry in `FEATURE_KEYS`/`FEATURES`/`DEFAULT_FEATURES` in `features.ts`), the dashboard `tabs` it adds (a `PermissionKey` each, with its label in `permissions.ts`), the `widgets` it provides, and the website `reservedScreenKeys` it uses. The core derives from this: tab switches (`TAB_FEATURE`), widget switches (`WIDGET_FEATURE`) and reserved screen keys.
2. **Backend**: a Nest module under `apps/api/src/<module>/`. Put `@Feature('<key>')` on every controller so a switched-off module answers 404. In `onModuleInit`, call `WidgetProviders.register([...types], fn)` so the page renderer fills your widgets without importing your code. Return `null` from `fn` to leave a widget off the page.
3. **Database**: add models to `schema.prisma`, run `npm run db:postgres:sync -w @cms/api`, and add a migration under `prisma/postgres/migrations/`.
4. **Widgets**: add the type to `WIDGET_TYPES` and `WIDGET_CATALOG` in `packages/shared/src/index.ts` (use field type `model` for a collection picker, `form` for a form picker), then render it in `apps/admin/src/components/WidgetPreview.tsx` and `apps/mobile/src/widgets.tsx`.
5. **Dashboard pages** under `apps/admin/src/app/admin-app/(dash)/<module>/` and an entry in `Shell.tsx`.
6. **Tests** next to `apps/api/test/records.spec.ts`: access by role, the switch turning routes off (404), validation and the widget.
7. Optionally a **template** in `apps/api/src/platform/templates.ts`.

Existing examples: `shop` (food ordering, `apps/api/src/shop`) and `records` (custom data, `apps/api/src/records`).
