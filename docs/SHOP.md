# KK Shop

## Rules the code enforces
- Money is integer paise (₹1 = 100). `formatMoney` groups digits the Indian way.
- The server recomputes every price. Items, option choices, delivery fee, tax and tip are checked again when the order is placed.
- Closed restaurants, paused restaurants, unavailable items, minimum order and delivery radius block an order with a clear message.
- Limits: 3 login codes per phone and 10 per IP per 10 minutes, 5 wrong tries per code, 5 open orders, 10 orders per hour, cash-on-delivery cap from Shop settings.
- Order flow: `placed → accepted → preparing → ready → out_for_delivery → delivered`. Cancel/reject needs a reason. The customer can cancel only while `placed`.

## Payment methods
`PAYMENT_METHODS` in `packages/shared/src/shop.ts` lists methods. Only `cod` is implemented. `razorpay` and `stripe` are listed with `implemented:false`, so they cannot be switched on yet.

To add a gateway (example: Razorpay):
1. Add its keys to the integrations registry (`INTEGRATIONS` in shared) so the super admin can enter them in Features & keys.
2. In `orders.service.ts`, `place()`: for the new method, create the gateway order, store its id on the `Order` (add a column), and set `paymentStatus: 'pending'`.
3. Add a webhook endpoint that verifies the gateway signature and marks the order `paid` (or `failed`).
4. Set `implemented: true` for the method in shared, and add tests (signature check, double webhook, amount mismatch).
5. Show the method in the website cart and app cart (they read `config.paymentMethods`; online methods need the gateway's checkout step).
Never trust the browser's "payment done" message. Only the signed webhook marks an order paid.

## Setup
1. `npm run db:push -w @cms/api` (SQLite) or `db:postgres:deploy` (PostgreSQL).
2. `npm run db:seed:shop -w @cms/api` for demo data (safe to repeat).
3. Features & keys: keep "Shop" on, fill "SMS gateway".
4. Shop settings: fees, tax, tips, timezone, COD cap.

## Mobile app
`apps/mobile`: when the server has the shop on, the app shows tabs Home, Search, Cart, Orders, Account. Token and cart are kept in AsyncStorage. Set `EXPO_PUBLIC_API_URL` for a real device.

## Not built yet
Online payments, delivery-partner app, live map tracking, ratings and reviews, coupons, push notifications on status changes, multi-city.
