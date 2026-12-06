import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { DEFAULT_COMMERCE, DEFAULT_FEATURES, distanceKm } from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });
const HQ = { lat: 17.385, lng: 78.4867 };
let phoneSeq = 7000000000 + Math.floor(Math.random() * 900000000);
const newPhone = () => String(phoneSeq++);
/** A fresh client address per call, so the per-IP login limits do not interfere with unrelated tests. */
let ipSeq = 1;
const ip = () => `10.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}.9`;

/** In development the SMS is written to the logs; this reads the latest code sent to a number. */
async function lastCode(phone: string) {
  const row = await c.prisma.log.findFirst({ where: { action: 'sms.not_sent', message: { contains: `+91${phone}` } }, orderBy: { createdAt: 'desc' } });
  return JSON.parse(row!.meta!).message.split(' ')[0] as string;
}
async function loginCustomer(name = 'Asha') {
  const phone = newPhone();
  await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
  const r = await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code: await lastCode(phone), name }).expect(200);
  return { phone, token: r.body.token as string, id: r.body.customer.id as string };
}
const cust = (t: string) => ({ Authorization: `Bearer ${t}` });

async function makeRestaurant(over: Record<string, unknown> = {}) {
  const name = over.name ? String(over.name) : uniq('Biryani House ');
  const r = await c.http().post(`${V}/shop-admin/restaurants`).set(S()).send({ name, cuisines: ['Biryani', 'North Indian'], lat: HQ.lat, lng: HQ.lng, prepMinutes: 20, costForTwo: 40000, minOrder: 10000, deliveryRadiusKm: 10, ...over }).expect(201);
  const cat = await c.http().post(`${V}/shop-admin/restaurants/${r.body.id}/categories`).set(S()).send({ name: 'Mains' }).expect(201);
  const item = async (b: Record<string, unknown>) => (await c.http().post(`${V}/shop-admin/restaurants/${r.body.id}/items`).set(S()).send({ categoryId: cat.body.id, isVeg: false, ...b }).expect(201)).body;
  const biryani = await item({ name: 'Chicken Biryani', price: 25000, options: [{ name: 'Size', required: true, choices: [{ name: 'Regular', price: 0 }, { name: 'Large', price: 6000 }] }] });
  const dessert = await item({ name: 'Gulab Jamun', price: 8000, isVeg: true });
  const soldOut = await item({ name: 'Special Thali', price: 30000, available: false });
  return { id: r.body.id as string, slug: r.body.slug as string, name, cat: cat.body.id as string, biryani, dessert, soldOut };
}
async function address(token: string, over: Record<string, unknown> = {}) {
  return (await c.http().post(`${V}/shop/addresses`).set(cust(token)).send({ label: 'Home', line1: '12 Road No 3, Banjara Hills', city: 'Hyderabad', pincode: '500034', lat: 17.395, lng: 78.49, ...over }).expect(201)).body;
}
const order = (token: string, body: any) => c.http().post(`${V}/shop/orders`).set(cust(token)).send({ paymentMethod: 'cod', ...body });

describe('customer login by one-time code', () => {
  it('rejects a bad number, never reveals whether a number has an account, and issues a working customer token', async () => {
    expect((await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone: '12345' })).status).toBe(400);
    const phone = newPhone();
    const a = await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
    expect(a.body).toEqual({ ok: true, resendInSeconds: 30 });
    const code = await lastCode(phone);
    expect(code).toMatch(/^\d{6}$/);
    const v = await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone: `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`, code, name: 'Ravi' }).expect(200);
    expect(v.body).toMatchObject({ isNew: true, customer: { phone: `+91${phone}`, name: 'Ravi' } });
    expect((await c.http().get(`${V}/shop/me`).set(cust(v.body.token)).expect(200)).body.phone).toBe(`+91${phone}`);
    // the code is stored hashed
    const row = await c.prisma.otpCode.findFirst({ where: { phone: `+91${phone}` } });
    expect(row!.codeHash).not.toContain(code);
  });

  it('a code works once, a wrong code is counted, and five wrong tries kill it', async () => {
    const phone = newPhone();
    await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
    const code = await lastCode(phone);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code: wrong })).status).toBe(401);
    const dead = await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code });
    expect(dead.status).toBe(401);
    expect(dead.body.message).toMatch(/expired/);

    const p2 = newPhone();
    await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone: p2 }).expect(200);
    const code2 = await lastCode(p2);
    await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone: p2, code: code2 }).expect(200);
    expect((await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone: p2, code: code2 })).status).toBe(401); // already used
  });

  it('a new code cancels the older one, and codes expire', async () => {
    const phone = newPhone();
    await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
    const first = await lastCode(phone);
    await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
    const second = await lastCode(phone);
    if (first !== second) expect((await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code: first })).status).toBe(401);
    await c.prisma.otpCode.updateMany({ where: { phone: `+91${phone}`, usedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await c.http().post(`${V}/shop/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code: second })).status).toBe(401);
  });

  it('limits how many codes one number can request', async () => {
    const phone = newPhone();
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone })).status);
    expect(codes.slice(0, 3)).toEqual([200, 200, 200]);
    expect(codes.slice(3)).toEqual([429, 429]);
  });

  it('customer tokens and staff tokens are not interchangeable', async () => {
    const { token } = await loginCustomer();
    expect((await c.http().get(`${V}/auth/me`).set(cust(token))).status).toBe(401);
    expect((await c.http().get(`${V}/users`).set(cust(token))).status).toBe(403 === 0 ? 0 : 401);
    expect((await c.http().get(`${V}/shop-admin/orders`).set(cust(token))).status).toBe(401);
    expect((await c.http().get(`${V}/shop/me`).set(bearer(c.super))).status).toBe(401);
    expect((await c.http().get(`${V}/shop/orders`)).status).toBe(401);
  });

  it('"log out everywhere" ends every earlier token', async () => {
    const { token } = await loginCustomer();
    await c.http().post(`${V}/shop/logout-all`).set(cust(token)).expect(200);
    expect((await c.http().get(`${V}/shop/me`).set(cust(token))).status).toBe(401);
  });

  it('in production, refuses to create a code that cannot be delivered', async () => {
    const was = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const r = await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone: newPhone() });
      expect(r.status).toBe(503);
      expect(r.body.message).toMatch(/not available/);
    } finally { process.env.NODE_ENV = was; }
  });

  it('sends the code through the configured SMS gateway, with the secret header and the filled-in body', async () => {
    const seen: { headers: any; body: any }[] = [];
    const gw: Server = createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => { seen.push({ headers: req.headers, body: JSON.parse(b) }); res.end('{}'); }); });
    await new Promise<void>((r) => gw.listen(0, '127.0.0.1', r));
    const port = (gw.address() as AddressInfo).port;
    await c.http().put(`${V}/integrations/sms`).set(S()).send({ values: { url: `http://127.0.0.1:${port}/send`, authHeaderValue: 'Bearer top-secret-key', bodyTemplate: '{"to":"{phone}","text":"{message}","sender":"KKSHOP"}' } }).expect(200);
    try {
      const phone = newPhone();
      await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
      expect(seen).toHaveLength(1);
      expect(seen[0].headers.authorization).toBe('Bearer top-secret-key');
      expect(seen[0].body).toMatchObject({ to: `+91${phone}`, sender: 'KKSHOP' });
      expect(seen[0].body.text).toMatch(/^\d{6} is your KK Shop login code/);
      const raw = (await c.prisma.setting.findUnique({ where: { key: 'integration:sms' } }))!.value;
      expect(raw).not.toContain('top-secret-key'); // stored encrypted
    } finally {
      await c.http().put(`${V}/integrations/sms`).set(S()).send({ values: { url: '', authHeaderValue: '', bodyTemplate: '' } });
      gw.close();
    }
  });
});

describe('browsing', () => {
  it('lists, filters, sorts and searches restaurants; hides unlisted ones', async () => {
    const tag = uniq('tag');
    const veg = await makeRestaurant({ name: `Green ${tag}`, isVeg: true, cuisines: [`Salads${tag}`] });
    const meat = await makeRestaurant({ name: `Grill ${tag}`, cuisines: [`Kebabs${tag}`] });
    await c.prisma.restaurant.update({ where: { id: veg.id }, data: { rating: 4.6, ratingCount: 120 } });
    await c.prisma.restaurant.update({ where: { id: meat.id }, data: { rating: 3.9, ratingCount: 40 } });

    const all = (await c.http().get(`${V}/shop/restaurants?q=${tag}&sort=rating`).expect(200)).body;
    expect(all.items.map((r: any) => r.name)).toEqual([`Green ${tag}`, `Grill ${tag}`]);
    expect((await c.http().get(`${V}/shop/restaurants?q=${tag}&veg=1`)).body.items.map((r: any) => r.name)).toEqual([`Green ${tag}`]);
    expect((await c.http().get(`${V}/shop/restaurants?cuisine=Kebabs${tag}`)).body.items.map((r: any) => r.name)).toEqual([`Grill ${tag}`]);
    expect((await c.http().get(`${V}/shop/restaurants?q=${tag}&minRating=4`)).body.items).toHaveLength(1);
    expect(all.items[0]).toMatchObject({ rating: 4.6, open: true, isVeg: true, minOrder: 10000 });

    await c.http().patch(`${V}/shop-admin/restaurants/${meat.id}`).set(S()).send({ active: false }).expect(200);
    expect((await c.http().get(`${V}/shop/restaurants?q=${tag}`)).body.items).toHaveLength(1);
    expect((await c.http().get(`${V}/shop/restaurants/${meat.slug}`)).status).toBe(404);
  });

  it('shows menus with sold-out dishes marked, finds dishes by name, and lists cuisines', async () => {
    const r = await makeRestaurant();
    const d = (await c.http().get(`${V}/shop/restaurants/${r.slug}`).expect(200)).body;
    const dishes = d.menu[0].items;
    expect(dishes.map((i: any) => [i.name, i.available])).toEqual([['Chicken Biryani', true], ['Gulab Jamun', true], ['Special Thali', false]]);
    expect(dishes[0].options[0]).toMatchObject({ name: 'Size', required: true });
    const s = (await c.http().get(`${V}/shop/search?q=gulab`).expect(200)).body;
    expect(s.dishes.some((x: any) => x.name === 'Gulab Jamun' && x.restaurant.slug === r.slug)).toBe(true);
    expect((await c.http().get(`${V}/shop/search?q=g`)).body).toEqual({ restaurants: [], dishes: [] }); // too short
    expect((await c.http().get(`${V}/shop/cuisines`).expect(200)).body.map((x: any) => x.name)).toEqual(expect.arrayContaining(['Biryani']));
  });

  it('knows when a restaurant is closed, and hides ones that cannot reach the position', async () => {
    const closed = await makeRestaurant({ openingHours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] } });
    expect((await c.http().get(`${V}/shop/restaurants/${closed.slug}`)).body.open).toBe(false);
    const far = await makeRestaurant({ lat: 28.61, lng: 77.2, name: uniq('Delhi ') }); // Delhi: about 1,250 km away
    const near = (await c.http().get(`${V}/shop/restaurants?lat=${HQ.lat}&lng=${HQ.lng}&q=Delhi`)).body.items;
    expect(near.find((x: any) => x.slug === far.slug)).toBeUndefined();
    const anywhere = (await c.http().get(`${V}/shop/restaurants?q=Delhi`)).body.items;
    expect(anywhere.find((x: any) => x.slug === far.slug)).toBeTruthy();
  });
});

describe('prices and orders', () => {
  it('prices the cart from the database and ignores any price the client sends', async () => {
    const r = await makeRestaurant();
    const { token } = await loginCustomer(); const a = await address(token);
    const q = await c.http().post(`${V}/shop/quote`).set(cust(token)).send({
      restaurantId: r.id, addressId: a.id,
      lines: [{ itemId: r.biryani.id, qty: 2, price: 1, unit: 1, choices: { Size: ['Large'] } }, { itemId: r.dessert.id, qty: 1, price: 1 }],
    }).expect(200);
    const subtotal = 2 * (25000 + 6000) + 8000;
    const dist = distanceKm(HQ, { lat: 17.395, lng: 78.49 }) * 1.25;
    const fee = 3000 + Math.ceil(Math.max(0, dist - 2)) * 800;
    expect(q.body).toMatchObject({ subtotal, deliveryFee: subtotal >= 49900 ? 0 : fee, tax: Math.round(subtotal * 0.05), issues: [] });
    expect(q.body.total).toBe(q.body.subtotal + q.body.deliveryFee + q.body.tax + q.body.tip);
    expect(q.body.items[0]).toMatchObject({ name: 'Chicken Biryani', qty: 2, unit: 31000, choices: [{ group: 'Size', name: 'Large', price: 6000 }] });
  });

  it('refuses bad carts: unknown or other-restaurant dishes, silly quantities, missing required options', async () => {
    const r = await makeRestaurant(); const other = await makeRestaurant();
    const { token } = await loginCustomer(); const a = await address(token);
    const q = (lines: any[]) => c.http().post(`${V}/shop/quote`).set(cust(token)).send({ restaurantId: r.id, addressId: a.id, lines });
    expect((await q([{ itemId: other.dessert.id, qty: 1 }])).status).toBe(400);               // another restaurant's dish
    expect((await q([{ itemId: 'nope', qty: 1 }])).status).toBe(400);
    expect((await q([{ itemId: r.dessert.id, qty: 0 }])).status).toBe(400);
    expect((await q([{ itemId: r.dessert.id, qty: 21 }])).status).toBe(400);
    expect((await q([{ itemId: r.dessert.id, qty: 1.5 }])).status).toBe(400);
    expect((await q([])).status).toBe(400);
    const missing = await q([{ itemId: r.biryani.id, qty: 1 }]);
    expect(missing.status).toBe(400);
    expect(missing.body.message).toMatch(/Choose Size/);
    const sold = await q([{ itemId: r.soldOut.id, qty: 1 }, { itemId: r.dessert.id, qty: 2 }]);
    expect(sold.body.issues).toEqual(expect.arrayContaining([expect.stringMatching(/Special Thali is not available/)]));
  });

  it('places a cash on delivery order that keeps its own copy of prices and address', async () => {
    const r = await makeRestaurant();
    const { token } = await loginCustomer(); const a = await address(token);
    const placed = await order(token, { restaurantId: r.id, addressId: a.id, tip: 2000, note: 'Less spicy', lines: [{ itemId: r.biryani.id, qty: 1, choices: { Size: ['Regular'] } }, { itemId: r.dessert.id, qty: 2 }] }).expect(201);
    expect(placed.body).toMatchObject({ status: 'placed', paymentMethod: 'cod', paymentStatus: 'pending', tip: 2000, note: 'Less spicy', subtotal: 41000 });
    expect(placed.body.number).toMatch(/^KK\d{6}-\d{4}$/);
    expect(placed.body.history).toHaveLength(1);

    // the restaurant raises prices and the customer edits the saved address: the placed order does not change
    await c.http().patch(`${V}/shop-admin/restaurants/${r.id}/items/${r.biryani.id}`).set(S()).send({ price: 99900 }).expect(200);
    await c.http().patch(`${V}/shop/addresses/${a.id}`).set(cust(token)).send({ label: 'Home', line1: 'Somewhere else entirely', city: 'Pune', pincode: '411001' }).expect(200);
    const again = (await c.http().get(`${V}/shop/orders/${placed.body.id}`).set(cust(token)).expect(200)).body;
    expect(again.items[0].unit).toBe(25000);
    expect(again.total).toBe(placed.body.total);
    expect(again.address.line1).toBe('12 Road No 3, Banjara Hills');
  });

  it('allows cash on delivery only, even when a gateway is switched on in the settings', async () => {
    const r = await makeRestaurant();
    const { token } = await loginCustomer(); const a = await address(token);
    const body = { restaurantId: r.id, addressId: a.id, lines: [{ itemId: r.dessert.id, qty: 2 }] };
    expect((await order(token, { ...body, paymentMethod: 'razorpay' })).status).toBe(400);
    expect((await order(token, { ...body, paymentMethod: 'stripe' })).status).toBe(400);
    await c.http().put(`${V}/settings/commerce`).set(S()).send({ paymentMethods: { cod: true, razorpay: true, stripe: true } }).expect(200);
    expect((await c.http().get(`${V}/shop/config`)).body.paymentMethods).toEqual([{ key: 'cod', label: 'Cash on delivery' }]);
    expect((await order(token, { ...body, paymentMethod: 'razorpay' })).status).toBe(400);
    expect((await order(token, body)).status).toBe(201);
    await c.http().put(`${V}/settings/commerce`).set(S()).send({ paymentMethods: { cod: true, razorpay: false, stripe: false } });
  });

  it('enforces minimum order, delivery range, opening hours, paused restaurants and the cash limit', async () => {
    const { token } = await loginCustomer(); const a = await address(token);
    const base = (r: any, qty = 1, item = r.dessert) => ({ restaurantId: r.id, addressId: a.id, lines: [{ itemId: item.id, qty }] });

    const r = await makeRestaurant({ minOrder: 20000 });
    const small = await order(token, base(r, 1));
    expect(small.status).toBe(400); expect(JSON.stringify(small.body.message)).toMatch(/minimum order here is ₹200/);
    expect((await order(token, base(r, 3))).status).toBe(201);

    const tight = await makeRestaurant({ deliveryRadiusKm: 0.5, minOrder: 0 });
    expect(JSON.stringify((await order(token, base(tight, 2))).body.message)).toMatch(/delivers up to 0.5 km/);

    const paused = await makeRestaurant({ minOrder: 0 });
    await c.http().patch(`${V}/shop-admin/restaurants/${paused.id}`).set(S()).send({ acceptingOrders: false }).expect(200);
    expect(JSON.stringify((await order(token, base(paused, 2))).body.message)).toMatch(/not taking orders/);

    const shut = await makeRestaurant({ minOrder: 0, openingHours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] } });
    expect(JSON.stringify((await order(token, base(shut, 2))).body.message)).toMatch(/closed right now/);

    const big = await makeRestaurant({ minOrder: 0 });
    const huge = await order(token, { restaurantId: big.id, addressId: a.id, lines: [{ itemId: big.soldOut.id, qty: 1 }] });
    expect(huge.status).toBe(400); // sold out
    await c.http().patch(`${V}/shop-admin/restaurants/${big.id}/items/${big.soldOut.id}`).set(S()).send({ available: true, price: 5_000_000 }).expect(200);
    expect(JSON.stringify((await order(token, { restaurantId: big.id, addressId: a.id, lines: [{ itemId: big.soldOut.id, qty: 1 }] })).body.message)).toMatch(/Cash on delivery is available up to ₹3,000/);
  });

  it('limits orders in progress per customer and requires one of the customer\'s own addresses', async () => {
    const r = await makeRestaurant({ minOrder: 0 });
    const mine = await loginCustomer(); const theirs = await loginCustomer();
    const mineAddr = await address(mine.token); const theirAddr = await address(theirs.token);
    const lines = [{ itemId: r.dessert.id, qty: 1 }];
    expect((await order(mine.token, { restaurantId: r.id, addressId: theirAddr.id, lines })).status).toBe(400); // someone else's address
    for (let i = 0; i < 5; i++) await order(mine.token, { restaurantId: r.id, addressId: mineAddr.id, lines }).expect(201);
    const sixth = await order(mine.token, { restaurantId: r.id, addressId: mineAddr.id, lines });
    expect(sixth.status).toBe(400); expect(sixth.body.message).toMatch(/already have 5 orders/);
  });
});

describe('order lifecycle and who may change it', () => {
  async function placed() {
    const r = await makeRestaurant({ minOrder: 0 });
    const cu = await loginCustomer(); const a = await address(cu.token);
    const o = (await order(cu.token, { restaurantId: r.id, addressId: a.id, lines: [{ itemId: r.dessert.id, qty: 2 }] }).expect(201)).body;
    return { r, cu, o };
  }
  const setStatus = (token: string, id: string, status: string, extra: any = {}) => c.http().post(`${V}/shop-admin/orders/${id}/status`).set(bearer(token)).send({ status, ...extra });

  it('walks from placed to delivered, marks cash as paid on delivery, and records who did what', async () => {
    const { r, cu, o } = await placed();
    const staff = await makeUser(c, 'admin', ['orders']);
    for (const [to, extra] of [['accepted', { etaMinutes: 35 }], ['preparing', {}], ['ready', {}], ['out_for_delivery', {}]] as const) {
      expect((await setStatus(staff.token, o.id, to, extra)).status).toBe(200);
    }
    expect((await c.http().get(`${V}/shop/orders/${o.id}`).set(cust(cu.token))).body).toMatchObject({ status: 'out_for_delivery', paymentStatus: 'pending', etaMinutes: 35 });
    const done = await setStatus(staff.token, o.id, 'delivered').expect(200);
    expect(done.body).toMatchObject({ status: 'delivered', paymentStatus: 'paid' });
    expect(done.body.history.map((h: any) => h.status)).toEqual(['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered']);
    expect(done.body.history[1].by).toBe(staff.email);
    expect((await setStatus(staff.token, o.id, 'preparing')).status).toBe(400); // finished orders never reopen
    expect(r.id).toBeTruthy();
  });

  it('refuses skipped steps, and a cancel or reject without a written reason', async () => {
    const { o } = await placed();
    const staff = await makeUser(c, 'admin', ['orders']);
    expect((await setStatus(staff.token, o.id, 'delivered')).status).toBe(400);
    expect((await setStatus(staff.token, o.id, 'ready')).status).toBe(400);
    expect((await setStatus(staff.token, o.id, 'nonsense')).status).toBe(400);
    expect((await setStatus(staff.token, o.id, 'rejected')).status).toBe(400);
    expect((await setStatus(staff.token, o.id, 'rejected', { reason: 'ok' })).status).toBe(400); // too short to be useful
    const r = await setStatus(staff.token, o.id, 'rejected', { reason: 'Out of chicken today' }).expect(200);
    expect(r.body).toMatchObject({ status: 'rejected', cancelReason: 'Out of chicken today' });
  });

  it('lets the customer cancel only before the restaurant accepts, and shows orders only to their owner', async () => {
    const a = await placed(); const b = await placed();
    const staff = await makeUser(c, 'admin', ['orders']);
    expect((await c.http().get(`${V}/shop/orders/${a.o.id}`).set(cust(b.cu.token))).status).toBe(404);   // someone else's order
    expect((await c.http().post(`${V}/shop/orders/${a.o.id}/cancel`).set(cust(b.cu.token))).status).toBe(404);
    expect((await c.http().get(`${V}/shop/orders`).set(cust(b.cu.token))).body.map((x: any) => x.id)).toEqual([b.o.id]);

    await setStatus(staff.token, a.o.id, 'accepted').expect(200);
    const late = await c.http().post(`${V}/shop/orders/${a.o.id}/cancel`).set(cust(a.cu.token));
    expect(late.status).toBe(400); expect(late.body.message).toMatch(/already started/);

    const ok = await c.http().post(`${V}/shop/orders/${b.o.id}/cancel`).set(cust(b.cu.token)).expect(200);
    expect(ok.body).toMatchObject({ status: 'cancelled', cancelReason: 'Cancelled by customer' });
  });

  it('keeps restaurant staff inside their own restaurant', async () => {
    const mine = await placed(); const other = await placed();
    const staff = await makeUser(c, 'admin', ['orders']); // needed only to create the restaurant account below
    expect(staff.id).toBeTruthy();
    const email = `${uniq('chef')}@test.local`;
    const created = await c.http().post(`${V}/users`).set(S()).send({ email, name: 'Chef', password: 'Password123', role: 'restaurant', restaurantId: mine.r.id, permissions: ['orders', 'menu', 'users', 'logs', 'push'] }).expect(201);
    expect(created.body.permissions).toEqual(['menu', 'orders'].sort((a, b) => ['orders', 'menu'].indexOf(a) - ['orders', 'menu'].indexOf(b)));
    const chef = (await c.http().post(`${V}/auth/login`).send({ email, password: 'Password123' })).body.accessToken as string;

    const seen = (await c.http().get(`${V}/shop-admin/orders`).set(bearer(chef)).expect(200)).body.items.map((o: any) => o.id);
    expect(seen).toEqual([mine.o.id]);
    expect((await c.http().get(`${V}/shop-admin/orders/${other.o.id}`).set(bearer(chef))).status).toBe(404);
    expect((await setStatus(chef, other.o.id, 'accepted')).status).toBe(404);
    expect((await setStatus(chef, mine.o.id, 'accepted')).status).toBe(200);
    expect((await c.http().get(`${V}/shop-admin/restaurants`).set(bearer(chef))).body.map((r: any) => r.id)).toEqual([mine.r.id]);
    expect((await c.http().get(`${V}/shop-admin/restaurants/${other.r.id}/menu`).set(bearer(chef))).status).toBe(404);
    expect((await c.http().patch(`${V}/shop-admin/restaurants/${other.r.id}/items/${other.r.dessert.id}`).set(bearer(chef)).send({ price: 1 })).status).toBe(404);

    // their own menu, and only the day-to-day fields of their own restaurant
    expect((await c.http().patch(`${V}/shop-admin/restaurants/${mine.r.id}/items/${mine.r.dessert.id}`).set(bearer(chef)).send({ available: false })).status).toBe(200);
    expect((await c.http().patch(`${V}/shop-admin/restaurants/${mine.r.id}`).set(bearer(chef)).send({ acceptingOrders: false, prepMinutes: 40 })).status).toBe(200);
    const name = await c.http().patch(`${V}/shop-admin/restaurants/${mine.r.id}`).set(bearer(chef)).send({ name: 'Renamed', minOrder: 0 });
    expect(name.status).toBe(403);
    // none of the technical areas
    for (const path of ['/users', '/logs', '/shop-admin/customers', '/features', '/shop-admin/cuisines']) expect([401, 403]).toContain((await c.http().get(`${V}${path}`).set(bearer(chef))).status);
  });

  it('a restaurant account must be linked to a real restaurant, and other roles cannot be', async () => {
    const make = (b: any) => c.http().post(`${V}/users`).set(S()).send({ email: `${uniq('x')}@test.local`, name: 'X', password: 'Password123', ...b });
    expect((await make({ role: 'restaurant' })).status).toBe(400);
    expect((await make({ role: 'restaurant', restaurantId: 'missing' })).status).toBe(400);
    const r = await makeRestaurant();
    const admin = await make({ role: 'admin', restaurantId: r.id }).expect(201);
    expect(admin.body.restaurantId).toBeNull();
  });

  it('refuses a status change that raced with another one', async () => {
    const { o } = await placed();
    const staff = await makeUser(c, 'admin', ['orders']);
    const results = await Promise.all([setStatus(staff.token, o.id, 'accepted'), setStatus(staff.token, o.id, 'rejected', { reason: 'Too busy tonight' })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  });
});

describe('admin tools and settings', () => {
  it('needs the right tabs for restaurants, customers and orders', async () => {
    const none = await makeUser(c, 'admin', ['media']);
    for (const p of ['/shop-admin/orders', '/shop-admin/restaurants', '/shop-admin/customers', '/shop-admin/stats']) expect((await c.http().get(`${V}${p}`).set(bearer(none.token))).status).toBe(403);
    const orders = await makeUser(c, 'admin', ['orders']);
    expect((await c.http().get(`${V}/shop-admin/stats`).set(bearer(orders.token))).status).toBe(200);
    expect((await c.http().post(`${V}/shop-admin/restaurants`).set(bearer(orders.token)).send({ name: 'Nope' })).status).toBe(403);
    expect((await c.http().get(`${V}/shop-admin/customers`).set(bearer(orders.token))).status).toBe(403);
    const cuisineAdmin = await makeUser(c, 'admin', ['restaurants', 'customers']);
    expect((await c.http().get(`${V}/shop-admin/customers`).set(bearer(cuisineAdmin.token))).status).toBe(200);
  });

  it('keeps restaurants that have orders, validates menus and hours, and gives clean web addresses', async () => {
    const r = await makeRestaurant({ name: 'Café Ünïcode & Sons!' });
    expect(r.slug).toBe('cafe-unicode-sons');
    const dup = await makeRestaurant({ name: 'Café Ünïcode & Sons!' });
    expect(dup.slug).toBe('cafe-unicode-sons-2');
    const bad = (b: any) => c.http().post(`${V}/shop-admin/restaurants/${r.id}/items`).set(S()).send({ categoryId: r.cat, name: 'x', price: 100, ...b });
    expect((await bad({ price: -1 })).status).toBe(400);
    expect((await bad({ price: 10.5 })).status).toBe(400);
    expect((await bad({ image: 'javascript:alert(1)' })).status).toBe(400);
    expect((await bad({ options: [{ name: 'A', choices: [] }] })).status).toBe(400);
    expect((await bad({ options: [{ name: 'A', choices: [{ name: 'x', price: -5 }] }] })).status).toBe(400);
    expect((await c.http().patch(`${V}/shop-admin/restaurants/${r.id}`).set(S()).send({ openingHours: { mon: [{ open: '9am', close: '10pm' }] } })).status).toBe(400);
    expect((await c.http().patch(`${V}/shop-admin/restaurants/${r.id}`).set(S()).send({ lat: 999, lng: 0 })).status).toBe(400);

    const cu = await loginCustomer(); const a = await address(cu.token);
    await order(cu.token, { restaurantId: r.id, addressId: a.id, lines: [{ itemId: r.dessert.id, qty: 2 }] }).expect(201);
    const del = await c.http().delete(`${V}/shop-admin/restaurants/${r.id}`).set(S());
    expect(del.status).toBe(400); expect(del.body.message).toMatch(/has orders/);
    expect((await c.http().delete(`${V}/shop-admin/restaurants/${dup.id}`).set(S())).status).toBe(200); // no orders: deletable
  });

  it('commerce settings: super admin only, validated, and they change the prices customers see', async () => {
    const admin = await makeUser(c, 'admin', ['settings', 'orders', 'restaurants']);
    expect((await c.http().put(`${V}/settings/commerce`).set(bearer(admin.token)).send({ taxPercent: 0 })).status).toBe(403);
    for (const bad of [{ taxPercent: 99 }, { deliveryBaseFee: -1 }, { timezone: 'Mars/Base' }, { paymentMethods: { cod: false } }]) expect((await c.http().put(`${V}/settings/commerce`).set(S()).send(bad)).status).toBe(400);

    const r = await makeRestaurant({ minOrder: 0 });
    const cu = await loginCustomer(); const a = await address(cu.token);
    const q = () => c.http().post(`${V}/shop/quote`).set(cust(cu.token)).send({ restaurantId: r.id, addressId: a.id, lines: [{ itemId: r.dessert.id, qty: 2 }] }).then((x) => x.body);
    expect((await q()).tax).toBe(Math.round(16000 * 0.05));
    await c.http().put(`${V}/settings/commerce`).set(S()).send({ taxPercent: 18, deliveryBaseFee: 5000 }).expect(200);
    const after = await q();
    expect(after.tax).toBe(Math.round(16000 * 0.18));
    expect(after.deliveryFee).toBeGreaterThanOrEqual(5000);
    await c.http().put(`${V}/settings/commerce`).set(S()).send({ taxPercent: DEFAULT_COMMERCE.taxPercent, deliveryBaseFee: DEFAULT_COMMERCE.deliveryBaseFee }).expect(200);
  });

  it('stops the shop pages from taking over a CMS page key', async () => {
    for (const key of ['restaurants', 'cart', 'checkout', 'orders', 'login']) expect((await c.http().post(`${V}/screens`).set(S()).send({ key, name: 'x' })).status).toBe(400);
    expect((await c.http().post(`${V}/screens`).set(S()).send({ key: uniq('okay'), name: 'x' })).status).toBe(201);
  });
});

describe('home page sections and the shop switch', () => {
  it('fills the restaurants and cuisines sections from the shop, and the switch removes them and the whole shop', async () => {
    const tag = uniq('home');
    const r = await makeRestaurant({ name: `Home ${tag}`, cuisines: [`Dosa${tag}`] });
    await c.prisma.restaurant.update({ where: { id: r.id }, data: { rating: 5, ratingCount: 999 } });
    await c.prisma.cuisine.create({ data: { name: `Dosa${tag}`, image: 'https://img.test/dosa.jpg', sort: 0 } });
    const s = await makeScreen(c, [{ type: 'restaurants', props: { heading: 'Near you', limit: 3, sort: 'rating' } }, { type: 'cuisines', props: { limit: 50 } }, { type: 'text', props: { text: 'hi' } }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);

    const pub = (await c.http().get(`${V}/public/screens/${s.key}`).expect(200)).body.widgets;
    expect(pub[0].props.items[0]).toMatchObject({ name: `Home ${tag}`, rating: 5, open: true });
    expect(pub[0].props.items.length).toBeLessThanOrEqual(3);
    expect(pub[1].props.items.find((i: any) => i.title === `Dosa${tag}`)).toMatchObject({ image: 'https://img.test/dosa.jpg', cuisine: `Dosa${tag}` });

    await c.http().put(`${V}/features`).set(S()).send({ features: { shop: false } }).expect(200);
    try {
      expect((await c.http().get(`${V}/shop/restaurants`)).status).toBe(404);
      expect((await c.http().post(`${V}/shop/auth/otp`).set('X-Forwarded-For', ip()).send({ phone: newPhone() })).status).toBe(404);
      expect((await c.http().get(`${V}/shop-admin/orders`).set(S())).status).toBe(404);
      expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets.map((w: any) => w.type)).toEqual(['text']);
      expect((await c.http().get(`${V}/public/config`)).body.features.shop).toBe(false);
    } finally { await c.http().put(`${V}/features`).set(S()).send({ features: { shop: DEFAULT_FEATURES.shop } }); }
    expect((await c.http().get(`${V}/shop/restaurants`)).status).toBe(200);
  });
});
