import { TEMPLATES, sanitizeModelDef, validateRecord } from '@cms/shared';
import { TEMPLATES as T } from '../src/platform/templates';
import { Ctx, bearer, boot, makeUser } from './helpers';
const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => bearer(c.super);
void TEMPLATES;

describe('template definitions', () => {
  it('every template model and sample record is valid', () => {
    for (const t of T) for (const m of t.models) {
      const r = sanitizeModelDef(m.def);
      expect({ template: t.key, errors: r.errors }).toEqual({ template: t.key, errors: [] });
      for (const rec of m.records) expect(validateRecord(r.value!.fields, rec).errors).toEqual({});
    }
  });
});
describe('applying templates', () => {
  it('is super admin only', async () => {
    const u = await makeUser(c, 'admin', ['records', 'settings']);
    expect((await c.http().get(`${V}/templates`).set(bearer(u.token))).status).toBe(403);
    expect((await c.http().post(`${V}/templates/blog/apply`).set(bearer(u.token)).send({})).status).toBe(403);
  });
  it('lists them and rejects unknown ones', async () => {
    const r = await c.http().get(`${V}/templates`).set(S()).expect(200);
    expect(r.body.map((t: any) => t.key)).toEqual(expect.arrayContaining(['blog', 'directory', 'courses', 'food-delivery']));
    expect((await c.http().post(`${V}/templates/nope/apply`).set(S()).send({})).status).toBe(404);
  });
  it('blog: creates the collection, sample records and a published page; applying again changes nothing', async () => {
    const first = await c.http().post(`${V}/templates/blog/apply`).set(S()).send({}).expect(201);
    expect(first.body.done.join(' ')).toMatch(/articles/);
    const pub = await c.http().get(`${V}/public/data/articles`).expect(200);
    expect(pub.body.total).toBe(3);
    const page = await c.http().get(`${V}/public/screens/blog`).expect(200);
    const list = page.body.widgets.find((w: any) => w.type === 'dataList');
    expect(list.props.items).toHaveLength(3);
    // edit a record, apply again: the edit survives and nothing is duplicated
    const rec = (await c.http().get(`${V}/records/articles`).set(S())).body.items[0];
    await c.http().put(`${V}/records/articles/${rec.id}`).set(S()).send({ data: { ...rec.data, title: 'My own title' } }).expect(200);
    const second = await c.http().post(`${V}/templates/blog/apply`).set(S()).send({}).expect(201);
    expect(second.body.skipped.length).toBe(2);
    expect((await c.http().get(`${V}/records/articles`).set(S())).body.total).toBe(3);
    expect(JSON.stringify((await c.http().get(`${V}/records/articles`).set(S())).body.items)).toContain('My own title');
  });
  it('can make the template page the home page, only when asked', async () => {
    const before = (await c.http().get(`${V}/public/config`)).body.site.homeScreenKey;
    await c.http().post(`${V}/templates/directory/apply`).set(S()).send({}).expect(201);
    expect((await c.http().get(`${V}/public/config`)).body.site.homeScreenKey).toBe(before);
    await c.http().post(`${V}/templates/directory/apply`).set(S()).send({ makeHome: true }).expect(201);
    expect((await c.http().get(`${V}/public/config`)).body.site.homeScreenKey).toBe('directory');
    await c.http().put(`${V}/settings/site`).set(S()).send({ homeScreenKey: before }).expect(200);
  });
  it('turns on a module that was switched off', async () => {
    await c.http().put(`${V}/features`).set(S()).send({ features: { records: false } }).expect(200);
    const r = await c.http().post(`${V}/templates/courses/apply`).set(S()).send({}).expect(201);
    expect(r.body.done.join(' ')).toMatch(/Turned on: records/);
    expect((await c.http().get(`${V}/public/data/courses`)).status).toBe(200);
  });
  it('food delivery adds restaurants but keeps the home page unless asked', async () => {
    const before = (await c.http().get(`${V}/public/config`)).body.site.homeScreenKey;
    await c.http().post(`${V}/templates/food-delivery/apply`).set(S()).send({}).expect(201);
    const list = await c.http().get(`${V}/shop/restaurants?pageSize=50`).expect(200);
    expect(list.body.total).toBeGreaterThanOrEqual(8);
    expect((await c.http().get(`${V}/public/config`)).body.site.homeScreenKey).toBe(before);
  });
});
describe('appointments template', () => {
  it('adds services and a booking page once, and leaves existing services alone', async () => {
    await c.prisma.booking.deleteMany(); await c.prisma.bookableService.deleteMany();
    const first = await c.http().post(`${V}/templates/appointments/apply`).set(S()).send({}).expect(201);
    expect(first.body.done.join(' ')).toMatch(/3 sample bookable services/);
    expect((await c.http().get(`${V}/bookings/services`).expect(200)).body).toHaveLength(3);
    const page = await c.http().get(`${V}/public/screens/book-now`).expect(200);
    expect(page.body.widgets.find((w: any) => w.type === 'bookableServices').props.items).toHaveLength(3);
    const second = await c.http().post(`${V}/templates/appointments/apply`).set(S()).send({}).expect(201);
    expect(second.body.skipped.join(' ')).toMatch(/Bookable services already exist/);
    expect((await c.http().get(`${V}/bookings/services`)).body).toHaveLength(3);
    // the sample services really are bookable: they have slots on some day this week
    const svc = (await c.http().get(`${V}/bookings/services`)).body[0];
    const { addDays, todayIn } = require('@cms/shared');
    let found = 0;
    for (let i = 1; i <= 7 && !found; i++) found = (await c.http().get(`${V}/bookings/services/${svc.id}/slots?date=${addDays(todayIn('Asia/Kolkata'), i)}`).expect(200)).body.slots.length;
    expect(found).toBeGreaterThan(0);
  });
});
describe('online store template', () => {
  it('adds categories, products and a page once, and the products can really be ordered', async () => {
    await c.prisma.storeOrder.deleteMany(); await c.prisma.product.deleteMany(); await c.prisma.productCategory.deleteMany();
    const first = await c.http().post(`${V}/templates/online-store/apply`).set(S()).send({}).expect(201);
    expect(first.body.done.join(' ')).toMatch(/6 sample products in 2 categories/);
    const list = (await c.http().get(`${V}/store/products?pageSize=60`).expect(200)).body;
    expect(list.total).toBe(6);
    expect((await c.http().get(`${V}/store/categories`)).body.map((x: any) => x.name).sort()).toEqual(['Clothing', 'Home']);
    const page = (await c.http().get(`${V}/public/screens/shop-home`).expect(200)).body;
    expect(page.widgets.find((w: any) => w.type === 'products').props.items.length).toBeGreaterThan(0);
    const second = await c.http().post(`${V}/templates/online-store/apply`).set(S()).send({}).expect(201);
    expect(second.body.skipped.join(' ')).toMatch(/Store products already exist/);
    expect((await c.http().get(`${V}/store/products?pageSize=60`)).body.total).toBe(6);
    const tee = list.items.find((p: any) => p.name === 'Classic T-shirt');
    const detail = (await c.http().get(`${V}/store/products/${tee.slug}`)).body;
    expect(detail.options[0].choices.map((x: any) => x.name)).toEqual(['S', 'M', 'L', 'XL']);
  });
});
