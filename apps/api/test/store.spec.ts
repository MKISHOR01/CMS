import { DEFAULT_STORE_SETTINGS, availableStorePayments, canStoreTransition, computeStoreQuote, sanitizeStoreSettings } from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';
const V = '/api/v1';
let c: Ctx;
const S = () => bearer(c.super);
const reset = (over: Record<string, unknown> = {}) => c.http().put(`${V}/settings/store`).set(S()).send({ ...DEFAULT_STORE_SETTINGS, minOrder: 0, shippingFlat: 4900, freeShippingAbove: 0, maxOpenOrders: 50, ...over }).expect(200);
beforeAll(async () => { c = await boot(); await reset(); });
afterAll(async () => { await c.app.close(); });
let ipSeq = 1;
const ip = () => `10.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}.5`;
let phoneSeq = Math.floor(Math.random() * 9000) + 1000;
const newPhone = () => `97${String(phoneSeq++).padStart(4, '0')}${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`;
async function lastCode(phone: string) {
  const row = await c.prisma.log.findFirst({ where: { action: 'sms.not_sent', message: { contains: `+91${phone}` } }, orderBy: { createdAt: 'desc' } });
  return JSON.parse(row!.meta!).message.split(' ')[0] as string;
}
async function customer() {
  const phone = newPhone();
  await c.http().post(`${V}/account/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
  const r = await c.http().post(`${V}/account/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code: await lastCode(phone), name: 'Asha' }).expect(200);
  const token = r.body.token as string;
  const addr = await c.http().post(`${V}/account/addresses`).set(bearer(token)).send({ label: 'Home', line1: '12 Test Road', city: 'Hyderabad', pincode: '500001' }).expect(201);
  return { token, id: r.body.customer.id as string, addressId: addr.body.id as string };
}
async function product(over: Record<string, unknown> = {}) {
  const r = await c.http().post(`${V}/store-admin/products`).set(S()).send({ name: uniq('Shirt '), price: 99900, stock: 10, ...over }).expect(201);
  return r.body as { id: string; slug: string; price: number };
}
const order = (u: { token: string; addressId: string }, lines: any[], extra: any = {}) => c.http().post(`${V}/store/orders`).set(bearer(u.token)).send({ lines, addressId: u.addressId, paymentMethod: 'cod', ...extra });
const stockOf = async (id: string) => (await c.prisma.product.findUnique({ where: { id } }))!.stock;

describe('store rules (shared)', () => {
  const s = { ...DEFAULT_STORE_SETTINGS, taxPercent: 5, shippingFlat: 5000, freeShippingAbove: 100000, minOrder: 20000 };
  it('adds shipping and tax, and ships free above the limit', () => {
    expect(computeStoreQuote([{ unit: 30000, qty: 2 }], s)).toEqual({ subtotal: 60000, shipping: 5000, tax: 3000, total: 68000, issues: [] });
    expect(computeStoreQuote([{ unit: 60000, qty: 2 }], s).shipping).toBe(0);
    expect(computeStoreQuote([{ unit: 100, qty: 1 }], s).issues[0]).toMatch(/minimum order/);
  });
  it('validates settings and offers only built payment methods', () => {
    expect(sanitizeStoreSettings({ taxPercent: 99, shippingFlat: -1, maxLines: 0 }).errors).toHaveLength(3);
    expect(availableStorePayments({ ...DEFAULT_STORE_SETTINGS, paymentMethods: { cod: true, razorpay: true, stripe: true } })).toEqual(['cod']);
    expect(canStoreTransition('placed', 'confirmed')).toBe(true);
    expect(canStoreTransition('shipped', 'cancelled')).toBe(false);
    expect(canStoreTransition('delivered', 'placed')).toBe(false);
  });
});

describe('catalogue (staff and public)', () => {
  it('needs the products tab; validates input', async () => {
    const none = await makeUser(c, 'admin', ['content']);
    expect((await c.http().get(`${V}/store-admin/products`).set(bearer(none.token))).status).toBe(403);
    const ok = await makeUser(c, 'admin', ['products']);
    expect((await c.http().post(`${V}/store-admin/products`).set(bearer(ok.token)).send({ name: uniq('P'), price: 100 })).status).toBe(201);
    for (const bad of [{ name: '', price: 100 }, { name: 'x' }, { name: 'x', price: -5 }, { name: 'x', price: 1.5 }, { name: 'x', price: 100, stock: -1 }, { name: 'x', price: 100, options: [{ name: 'Size', choices: [] }] }]) {
      expect({ bad, status: (await c.http().post(`${V}/store-admin/products`).set(S()).send(bad)).status }).toEqual({ bad, status: 400 });
    }
  });
  it('lists only active products with categories, search and sorting', async () => {
    const cat = (await c.http().post(`${V}/store-admin/categories`).set(S()).send({ name: uniq('Tops ') }).expect(201)).body;
    const a = await product({ name: uniq('Alpha '), price: 30000, categoryId: cat.id, featured: true });
    const b = await product({ name: uniq('Beta '), price: 10000, categoryId: cat.id });
    const hidden = await product({ name: uniq('Hidden '), categoryId: cat.id, active: false });
    const inCat = (await c.http().get(`${V}/store/products?category=${cat.slug}&sort=price_asc`).expect(200)).body;
    expect(inCat.items.map((p: any) => p.id)).toEqual([b.id, a.id]);
    expect(inCat.items.map((p: any) => p.id)).not.toContain(hidden.id);
    expect((await c.http().get(`${V}/store/products?category=${cat.slug}&sort=price_desc`)).body.items[0].id).toBe(a.id);
    expect((await c.http().get(`${V}/store/products?q=alpha`)).body.items.some((p: any) => p.id === a.id)).toBe(true);
    expect((await c.http().get(`${V}/store/categories`)).body.some((x: any) => x.slug === cat.slug && x.count === 2)).toBe(true);
    expect((await c.http().get(`${V}/store/products/${hidden.slug}`)).status).toBe(404);
    const detail = (await c.http().get(`${V}/store/products/${a.slug}`).expect(200)).body;
    expect(detail).toMatchObject({ name: expect.any(String), inStock: true, maxQty: 10 });
    expect(detail).not.toHaveProperty('stock'); // exact stock is not public
  });
  it('shows "only N left" when stock is low and marks sold-out products', async () => {
    const low = await product({ stock: 3 }); const gone = await product({ stock: 0 });
    expect((await c.http().get(`${V}/store/products/${low.slug}`)).body.lowStock).toBe(3);
    expect((await c.http().get(`${V}/store/products/${gone.slug}`)).body.inStock).toBe(false);
  });
});

describe('quote and checkout', () => {
  it('prices from the database, ignoring anything the browser claims', async () => {
    const u = await customer(); const p = await product({ price: 25000, options: [{ name: 'Size', required: true, choices: [{ name: 'M', price: 0 }, { name: 'XL', price: 5000 }] }] });
    const q = await c.http().post(`${V}/store/quote`).set(bearer(u.token)).send({ lines: [{ productId: p.id, qty: 2, choices: { Size: ['XL'] }, unit: 1, price: 1 }] }).expect(200);
    expect(q.body).toMatchObject({ subtotal: 60000, shipping: 4900, tax: 3000, total: 67900, issues: [] });
    expect((await c.http().post(`${V}/store/quote`).set(bearer(u.token)).send({ lines: [{ productId: p.id, qty: 1 }] })).status).toBe(400); // size is required
    expect((await c.http().post(`${V}/store/quote`).set(bearer(u.token)).send({ lines: [{ productId: p.id, qty: 99, choices: { Size: ['M'] } }] })).status).toBe(400);
    expect((await c.http().post(`${V}/store/quote`).set(bearer(u.token)).send({ lines: [] })).status).toBe(400);
    expect((await c.http().post(`${V}/store/quote`).send({ lines: [{ productId: p.id, qty: 1 }] })).status).toBe(401);
  });
  it('places an order, takes the stock, and keeps a snapshot even if the product changes or is deleted', async () => {
    const u = await customer(); const p = await product({ price: 50000, stock: 5 });
    const o = (await order(u, [{ productId: p.id, qty: 2 }], { note: 'Gift wrap' }).expect(201)).body;
    expect(o).toMatchObject({ status: 'placed', subtotal: 100000, paymentMethod: 'cod', paymentStatus: 'pending', note: 'Gift wrap' });
    expect(o.total).toBe(100000 + 4900 + 5000);
    expect(await stockOf(p.id)).toBe(3);
    await c.http().patch(`${V}/store-admin/products/${p.id}`).set(S()).send({ price: 1, name: 'Renamed' }).expect(200);
    await c.http().delete(`${V}/store-admin/products/${p.id}`).set(S()).expect(200);
    const again = (await c.http().get(`${V}/store/orders/${o.id}`).set(bearer(u.token)).expect(200)).body;
    expect(again.items[0]).toMatchObject({ qty: 2, unit: 50000 });
    expect(again.address.line1).toBe('12 Test Road');
  });
  it('refuses a sold-out item, too many, a stranger\'s address, unknown payments and oversized cash orders', async () => {
    const u = await customer(); const other = await customer();
    const few = await product({ stock: 1 }); const none = await product({ stock: 0 }); const big = await product({ price: 5_000_000, stock: 5 });
    expect((await order(u, [{ productId: few.id, qty: 2 }])).status).toBe(400);
    expect((await order(u, [{ productId: none.id, qty: 1 }])).status).toBe(400);
    expect((await order(u, [{ productId: few.id, qty: 1 }], { addressId: other.addressId })).status).toBe(400);
    expect((await order(u, [{ productId: few.id, qty: 1 }], { paymentMethod: 'razorpay' })).status).toBe(400);
    expect((await order(u, [{ productId: big.id, qty: 1 }])).status).toBe(400); // over the cash limit
    expect(await stockOf(few.id)).toBe(1);
  });
  it('minimum order and open-order limits', async () => {
    const u = await customer(); const p = await product({ price: 10000, stock: 50 });
    await reset({ minOrder: 50000 });
    expect((await order(u, [{ productId: p.id, qty: 1 }])).status).toBe(400);
    await reset({ maxOpenOrders: 1 });
    await order(u, [{ productId: p.id, qty: 1 }]).expect(201);
    expect((await order(u, [{ productId: p.id, qty: 1 }])).status).toBe(400);
    await reset();
  });
  it('never oversells: 5 shoppers race for 3 items', async () => {
    const p = await product({ stock: 3 }); const us = await Promise.all([1, 2, 3, 4, 5].map(() => customer()));
    const rs = await Promise.all(us.map((u) => order(u, [{ productId: p.id, qty: 1 }])));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(3);
    expect(await stockOf(p.id)).toBe(0);
  });
  it('a product without stock tracking is always available', async () => {
    const u = await customer(); const p = await product({ stock: null });
    await order(u, [{ productId: p.id, qty: 5 }]).expect(201);
    expect(await stockOf(p.id)).toBeNull();
  });
});

describe('fulfilment', () => {
  async function placed(stock = 5, qty = 2) { const u = await customer(); const p = await product({ stock }); const o = (await order(u, [{ productId: p.id, qty }]).expect(201)).body; return { u, p, o }; }
  const st = (id: string, body: any, token = c.super) => c.http().post(`${V}/store-admin/orders/${id}/status`).set(bearer(token)).send(body);
  it('moves through the steps, records tracking, and collects cash on delivery', async () => {
    const { u, o } = await placed(); const staff = await makeUser(c, 'admin', ['storeOrders']);
    expect((await st(o.id, { status: 'delivered' }, staff.token)).status).toBe(400);
    for (const s of ['confirmed', 'packed']) expect((await st(o.id, { status: s }, staff.token)).status).toBe(200);
    const shipped = await st(o.id, { status: 'shipped', carrier: 'BlueDart', trackingCode: 'BD123' }, staff.token).expect(200);
    expect(shipped.body).toMatchObject({ carrier: 'BlueDart', trackingCode: 'BD123' });
    const done = await st(o.id, { status: 'delivered' }, staff.token).expect(200);
    expect(done.body).toMatchObject({ status: 'delivered', paymentStatus: 'paid' });
    expect((await c.http().get(`${V}/store/orders/${o.id}`).set(bearer(u.token))).body.history.map((h: any) => h.status)).toEqual(['placed', 'confirmed', 'packed', 'shipped', 'delivered']);
    expect((await st(o.id, { status: 'cancelled', reason: 'x' })).status).toBe(400);
  });
  it('needs the storeOrders tab', async () => {
    const { o } = await placed(); const none = await makeUser(c, 'admin', ['products']);
    expect((await st(o.id, { status: 'confirmed' }, none.token)).status).toBe(403);
    expect((await c.http().get(`${V}/store-admin/orders`).set(bearer(none.token))).status).toBe(403);
  });
  it('rejecting or cancelling needs a reason and puts the stock back', async () => {
    const { u, p, o } = await placed(5, 2);
    expect(await stockOf(p.id)).toBe(3);
    expect((await st(o.id, { status: 'rejected' })).status).toBe(400);
    const r = await st(o.id, { status: 'rejected', reason: 'Out of material' }).expect(200);
    expect(r.body.cancelReason).toBe('Out of material');
    expect(await stockOf(p.id)).toBe(5);
    expect((await c.http().get(`${V}/store/orders/${o.id}`).set(bearer(u.token))).body.cancelReason).toBe('Out of material');
    expect((await st(o.id, { status: 'rejected', reason: 'again' })).status).toBe(400); // cannot restore the stock twice
    expect(await stockOf(p.id)).toBe(5);
  });
  it('customers cancel only before confirmation, and only their own', async () => {
    const { u, p, o } = await placed(5, 1); const other = await customer();
    expect((await c.http().post(`${V}/store/orders/${o.id}/cancel`).set(bearer(other.token))).status).toBe(404);
    expect((await c.http().get(`${V}/store/orders/${o.id}`).set(bearer(other.token))).status).toBe(404);
    await c.http().post(`${V}/store/orders/${o.id}/cancel`).set(bearer(u.token)).expect(200);
    expect(await stockOf(p.id)).toBe(5);
    const second = await placed(5, 1);
    await st(second.o.id, { status: 'confirmed' }).expect(200);
    expect((await c.http().post(`${V}/store/orders/${second.o.id}/cancel`).set(bearer(second.u.token))).status).toBe(403);
  });
  it('lists and searches orders for staff', async () => {
    const { o, u } = await placed();
    const list = await c.http().get(`${V}/store-admin/orders?q=${o.number}`).set(S()).expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].customer.id).toBe(u.id);
    expect((await c.http().get(`${V}/store-admin/orders?status=placed`).set(S())).body.total).toBeGreaterThanOrEqual(1);
  });
});

describe('module switch, settings and page section', () => {
  it('the products section fills, and everything goes away when the switch is off', async () => {
    const p = await product({ name: uniq('Sectioned '), featured: true });
    const page = await makeScreen(c, [{ type: 'products', props: { limit: 24 } }]);
    await c.http().post(`${V}/screens/${page.id}/publish`).set(S()).expect(201);
    expect((await c.http().get(`${V}/public/screens/${page.key}`).expect(200)).body.widgets[0].props.items.some((i: any) => i.id === p.id)).toBe(true);
    await c.http().put(`${V}/features`).set(S()).send({ features: { store: false } }).expect(200);
    try {
      expect((await c.http().get(`${V}/public/screens/${page.key}`)).body.widgets).toHaveLength(0);
      expect((await c.http().get(`${V}/store/products`)).status).toBe(404);
      expect((await c.http().get(`${V}/store-admin/products`).set(S())).status).toBe(404);
    } finally { await c.http().put(`${V}/features`).set(S()).send({ features: { store: true } }).expect(200); }
  });
  it('a screen cannot take the key "store"; settings are super admin only', async () => {
    expect((await c.http().post(`${V}/screens`).set(S()).send({ key: 'store', name: 'Store' })).status).toBe(400);
    const u = await makeUser(c, 'admin', ['settings', 'products', 'storeOrders']);
    expect((await c.http().put(`${V}/settings/store`).set(bearer(u.token)).send({ taxPercent: 1 })).status).toBe(403);
    expect((await c.http().put(`${V}/settings/store`).set(S()).send({ taxPercent: 80 })).status).toBe(400);
  });
  it('saved addresses work through the generic account routes and the shop routes alike', async () => {
    const u = await customer();
    expect((await c.http().get(`${V}/account/addresses`).set(bearer(u.token)).expect(200)).body).toHaveLength(1);
    expect((await c.http().get(`${V}/shop/addresses`).set(bearer(u.token)).expect(200)).body).toHaveLength(1);
    await c.http().delete(`${V}/account/addresses/${u.addressId}`).set(bearer(u.token)).expect(200);
    expect((await c.http().get(`${V}/shop/addresses`).set(bearer(u.token))).body).toHaveLength(0);
  });
});
