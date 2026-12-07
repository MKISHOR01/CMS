import { RESERVED_SCREEN_KEYS, WIDGET_FEATURE, MODULE_TAB_FEATURE, sanitizeModelDef, validateRecord, slugify } from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';
const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => bearer(c.super);
const def = (extra: any = {}) => ({
  name: 'Course', pluralName: 'Courses', titleField: 'title', subtitleField: 'level', imageField: 'cover',
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'level', label: 'Level', type: 'select', options: ['Beginner', 'Advanced'], required: true },
    { name: 'price', label: 'Price', type: 'number', min: 0 },
    { name: 'cover', label: 'Cover', type: 'image' },
    { name: 'live', label: 'Live', type: 'boolean' },
  ], ...extra,
});
const make = async (extra: any = {}) => { const key = uniq('m'); await c.http().post(`${V}/data-models`).set(S()).send({ key, def: def(extra) }).expect(201); return key; };

describe('module registry', () => {
  it('derives reserved keys, tab switches and widget switches from the modules', () => {
    expect(RESERVED_SCREEN_KEYS).toEqual(expect.arrayContaining(['restaurants', 'cart', 'd', 'preview']));
    expect(MODULE_TAB_FEATURE.orders).toBe('shop');
    expect(MODULE_TAB_FEATURE.records).toBe('records');
    expect(WIDGET_FEATURE.dataList).toBe('records');
    expect(WIDGET_FEATURE.restaurants).toBe('shop');
  });
});
describe('shared validators', () => {
  it('collects every model problem', () => {
    const r = sanitizeModelDef({ name: '', fields: [{ name: 'Bad Name', type: 'text' }, { name: 'a', type: 'select' }, { name: 'a', type: 'nope' }], titleField: 'zzz' });
    expect(r.value).toBeNull();
    expect(r.errors.length).toBeGreaterThanOrEqual(4);
  });
  it('validates record values and drops unknown keys', () => {
    const fields = sanitizeModelDef(def()).value!.fields;
    const ok = validateRecord(fields, { title: ' Intro ', level: 'Beginner', price: '1,200', live: 'true', hacker: 'x' });
    expect(ok.errors).toEqual({});
    expect(ok.value).toMatchObject({ title: 'Intro', level: 'Beginner', price: 1200, live: true });
    expect('hacker' in ok.value).toBe(false);
    const bad = validateRecord(fields, { title: '', level: 'Expert', price: -1, cover: 'javascript:alert(1)' });
    expect(Object.keys(bad.errors).sort()).toEqual(['cover', 'level', 'price', 'title']);
  });
  it('makes clean slugs', () => { expect(slugify('  Learn Node.js: Part 1! ')).toBe('learn-nodejs-part-1'); });
});
describe('collections (super admin)', () => {
  it('only the super admin can define them; a records user can read definitions', async () => {
    const u = await makeUser(c, 'admin', ['records']);
    expect((await c.http().post(`${V}/data-models`).set(bearer(u.token)).send({ key: uniq('m'), def: def() })).status).toBe(403);
    const key = await make();
    expect((await c.http().get(`${V}/data-models/${key}`).set(bearer(u.token))).status).toBe(200);
    const none = await makeUser(c, 'admin', ['content']);
    expect((await c.http().get(`${V}/data-models`).set(bearer(none.token))).status).toBe(403);
  });
  it('rejects bad keys, duplicate keys and invalid definitions with readable messages', async () => {
    expect((await c.http().post(`${V}/data-models`).set(S()).send({ key: 'Bad Key', def: def() })).status).toBe(400);
    const key = await make();
    expect((await c.http().post(`${V}/data-models`).set(S()).send({ key, def: def() })).status).toBe(400);
    const r = await c.http().post(`${V}/data-models`).set(S()).send({ key: uniq('m'), def: def({ titleField: 'price' }) });
    expect(r.status).toBe(400); expect(JSON.stringify(r.body)).toMatch(/title field must be a short text/);
  });
});
describe('records and public pages', () => {
  it('creates, validates, lists, edits, and keeps the slug stable', async () => {
    const key = await make(); const u = await makeUser(c, 'admin', ['records']);
    const a = await c.http().post(`${V}/records/${key}`).set(bearer(u.token)).send({ data: { title: 'Intro to Node', level: 'Beginner', price: 499 } }).expect(201);
    expect(a.body.slug).toBe('intro-to-node');
    const b = await c.http().post(`${V}/records/${key}`).set(bearer(u.token)).send({ data: { title: 'Intro to Node', level: 'Advanced' } }).expect(201);
    expect(b.body.slug).toBe('intro-to-node-2');
    const bad = await c.http().post(`${V}/records/${key}`).set(bearer(u.token)).send({ data: { title: 'x', level: 'Nope' } });
    expect(bad.status).toBe(400);
    const up = await c.http().put(`${V}/records/${key}/${a.body.id}`).set(bearer(u.token)).send({ data: { title: 'Renamed', level: 'Beginner' } }).expect(200);
    expect(up.body.slug).toBe('intro-to-node'); expect(up.body.title).toBe('Renamed');
    const list = await c.http().get(`${V}/records/${key}?q=renam`).set(bearer(u.token)).expect(200);
    expect(list.body.total).toBe(1);
  });
  it('a record id from another collection cannot be edited through this one', async () => {
    const k1 = await make(), k2 = await make();
    const r = await c.http().post(`${V}/records/${k1}`).set(S()).send({ data: { title: 'A', level: 'Beginner' } }).expect(201);
    expect((await c.http().put(`${V}/records/${k2}/${r.body.id}`).set(S()).send({ data: { title: 'B', level: 'Beginner' } })).status).toBe(404);
    expect((await c.http().delete(`${V}/records/${k2}/${r.body.id}`).set(S())).status).toBe(404);
  });
  it('visitors see only published records of public, enabled collections', async () => {
    const key = await make();
    await c.http().post(`${V}/records/${key}`).set(S()).send({ data: { title: 'Visible', level: 'Beginner', cover: 'https://x.test/a.jpg' } }).expect(201);
    await c.http().post(`${V}/records/${key}`).set(S()).send({ data: { title: 'Hidden draft', level: 'Beginner' }, published: false }).expect(201);
    const pub = await c.http().get(`${V}/public/data/${key}`).expect(200);
    expect(pub.body.items.map((i: any) => i.title)).toEqual(['Visible']);
    expect(pub.body.items[0]).toMatchObject({ subtitle: 'Beginner', image: 'https://x.test/a.jpg' });
    expect((await c.http().get(`${V}/public/data/${key}/visible`)).status).toBe(200);
    expect((await c.http().get(`${V}/public/data/${key}/hidden-draft`)).status).toBe(404);
    await c.http().put(`${V}/data-models/${key}`).set(S()).send({ publicRead: false }).expect(200);
    expect((await c.http().get(`${V}/public/data/${key}`)).status).toBe(404);
    expect((await c.http().get(`${V}/public/data/does-not-exist`)).status).toBe(404);
  });
  it('the switch turns every route off', async () => {
    const key = await make();
    await c.http().put(`${V}/features`).set(S()).send({ features: { records: false } }).expect(200);
    try {
      expect((await c.http().get(`${V}/public/data/${key}`)).status).toBe(404);
      expect((await c.http().get(`${V}/data-models`).set(S())).status).toBe(404);
    } finally { await c.http().put(`${V}/features`).set(S()).send({ features: { records: true } }).expect(200); }
  });
  it('deleting a collection deletes its records', async () => {
    const key = await make();
    await c.http().post(`${V}/records/${key}`).set(S()).send({ data: { title: 'A', level: 'Beginner' } }).expect(201);
    await c.http().delete(`${V}/data-models/${key}`).set(S()).expect(200);
    expect((await c.http().get(`${V}/records/${key}`).set(S())).status).toBe(404);
  });
});
describe('dataList section on a page', () => {
  it('is filled from the collection, and left off when the collection is missing or the switch is off', async () => {
    const key = await make();
    await c.http().post(`${V}/records/${key}`).set(S()).send({ data: { title: 'Shown', level: 'Beginner' } }).expect(201);
    const s = await makeScreen(c, [{ type: 'dataList', props: { model: key, limit: 5 } }, { type: 'dataList', props: { model: 'nope' } }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);
    const pub = await c.http().get(`${V}/public/screens/${s.key}`).expect(200);
    const lists = pub.body.widgets.filter((w: any) => w.type === 'dataList');
    expect(lists).toHaveLength(1);
    expect(lists[0].props.items.map((i: any) => i.title)).toEqual(['Shown']);
    await c.http().put(`${V}/features`).set(S()).send({ features: { records: false } }).expect(200);
    try {
      const off = await c.http().get(`${V}/public/screens/${s.key}`).expect(200);
      expect(off.body.widgets.filter((w: any) => w.type === 'dataList')).toHaveLength(0);
    } finally { await c.http().put(`${V}/features`).set(S()).send({ features: { records: true } }).expect(200); }
  });
  it('a screen cannot take the reserved key "d"', async () => {
    expect((await c.http().post(`${V}/screens`).set(S()).send({ key: 'd', name: 'D' })).status).toBe(400);
  });
});
