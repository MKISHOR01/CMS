import { DEFAULT_FEATURES, FEATURE_KEYS } from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });
const flags = (features: Record<string, boolean>) => c.http().put(`${V}/features`).set(S()).send({ features });
// switches saved through the API take effect at once (the cache is cleared). Only direct database edits need to wait out the 3s cache.
const settle = async () => undefined;
const waitForCache = () => new Promise((r) => setTimeout(r, 3100));
afterEach(async () => { await flags({ ...DEFAULT_FEATURES }); });

describe('access and validation', () => {
  it('is super admin only, lists every feature, and rejects unknown or non-boolean values', async () => {
    const admin = await makeUser(c, 'admin', ['settings', 'logs', 'theme']);
    expect((await c.http().get(`${V}/features`).set(bearer(admin.token))).status).toBe(403);
    expect((await c.http().get(`${V}/integrations`).set(bearer(admin.token))).status).toBe(403);
    expect((await c.http().put(`${V}/features`).set(bearer(admin.token)).send({ features: { push: false } })).status).toBe(403);
    const list = await c.http().get(`${V}/features`).set(S()).expect(200);
    expect(list.body.items.map((i: any) => i.key)).toEqual([...FEATURE_KEYS]);
    expect((await flags({ nonsense: true })).status).toBe(400);
    expect((await flags({ push: 'no' as any })).status).toBe(400);
  });

  it('any signed-in user can read the effective switches (the dashboard hides tabs from them)', async () => {
    const u = await makeUser(c, 'admin');
    const r = await c.http().get(`${V}/settings/runtime`).set(bearer(u.token)).expect(200);
    expect(r.body.features).toEqual(DEFAULT_FEATURES);
    expect(r.body.site.languages).toContain(r.body.site.defaultLanguage);
  });
});

describe('turning a feature off really stops it', () => {
  it('push: admin and public endpoints answer 404, data is kept', async () => {
    const u = await makeUser(c, 'admin', ['push']);
    await c.http().post(`${V}/public/push/register`).send({ token: 'ExponentPushToken[abcdefghijkl1234]', platform: 'ios' }).expect(200);
    await flags({ push: false }); await settle();
    expect((await c.http().get(`${V}/push`).set(bearer(u.token))).status).toBe(404);
    expect((await c.http().post(`${V}/public/push/register`).send({ token: 'ExponentPushToken[abcdefghijkl9999]' })).status).toBe(404);
    await flags({ push: true }); await settle();
    expect((await c.http().get(`${V}/push`).set(bearer(u.token)).expect(200)).body.devices).toBeGreaterThanOrEqual(1);
  }, 20000);

  it('forms: hidden from screens, submissions rejected, entries kept', async () => {
    const key = uniq('f');
    const f = await c.http().post(`${V}/forms`).set(S()).send({ key, name: key }).expect(201);
    await c.http().post(`${V}/public/forms/${key}/submit`).send({ name: 'Ann', email: 'a@b.co' }).expect(200);
    const s = await makeScreen(c, [{ type: 'form', props: { formKey: key } }, { type: 'text', props: { text: 'hello' } }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets.map((w: any) => w.type)).toEqual(['form', 'text']);

    await flags({ forms: false }); await settle();
    expect((await c.http().get(`${V}/public/forms/${key}`)).status).toBe(404);
    expect((await c.http().post(`${V}/public/forms/${key}/submit`).send({ name: 'Bo', email: 'b@b.co' })).status).toBe(404);
    expect((await c.http().get(`${V}/forms`).set(S())).status).toBe(404);
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets.map((w: any) => w.type)).toEqual(['text']);
    await flags({ forms: true }); await settle();
    expect((await c.http().get(`${V}/forms/${f.body.id}/submissions`).set(S()).expect(200)).body.total).toBe(1);
  }, 20000);

  it('analytics: events and reports stop, and the public config tells clients not to send', async () => {
    const s = await makeScreen(c, [{ type: 'text' }]);
    const ev = () => c.http().post(`${V}/public/events`).send({ type: 'view', platform: 'web', screenKey: s.key });
    expect((await ev()).status).toBe(202);
    await flags({ analytics: false }); await settle();
    expect((await ev()).status).toBe(404);
    expect((await c.http().get(`${V}/analytics/summary?days=7`).set(S())).status).toBe(404);
    expect((await c.http().get(`${V}/public/config`)).body.features.analytics).toBe(false);
  }, 20000);

  it('preview links: cannot be created and existing ones stop working', async () => {
    const s = await makeScreen(c, [{ type: 'text' }]);
    const link = await c.http().post(`${V}/screens/${s.id}/preview-link`).set(S()).send({}).expect(201);
    const token = link.body.url.split('/preview/')[1];
    await c.http().get(`${V}/public/preview/${token}`).expect(200);
    await flags({ previewLinks: false }); await settle();
    expect((await c.http().get(`${V}/public/preview/${token}`)).status).toBe(404);
    expect((await c.http().post(`${V}/screens/${s.id}/preview-link`).set(S()).send({})).status).toBe(404);
    await flags({ previewLinks: true }); await settle();
    await c.http().get(`${V}/public/preview/${token}`).expect(200); // the link was only paused
  }, 20000);

  it('scheduling: dates are ignored (everything shows) while off, and honoured again after', async () => {
    const past = new Date(Date.now() - 3600_000).toISOString();
    const s = await makeScreen(c, [{ type: 'text', props: { text: 'expired' }, patch: { endAt: past } }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets).toHaveLength(0);
    await flags({ scheduling: false }); await settle();
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets).toHaveLength(1);
    await flags({ scheduling: true }); await settle();
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets).toHaveLength(0);
  }, 20000);

  it('languages: only the main language is served while off, translations stay saved', async () => {
    await c.http().put(`${V}/settings/site`).set(S()).send({ languages: ['en', 'hi'], defaultLanguage: 'en' }).expect(200);
    const s = await makeScreen(c, [{ type: 'banner', props: { title: 'Hello' } }]);
    await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(S()).send({ translations: { hi: { title: 'नमस्ते' } } }).expect(200);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);
    expect((await c.http().get(`${V}/public/screens/${s.key}?lang=hi`)).body.widgets[0].props.title).toBe('नमस्ते');
    await flags({ languages: false }); await settle();
    expect((await c.http().get(`${V}/public/screens/${s.key}?lang=hi`)).body.widgets[0].props.title).toBe('Hello');
    expect((await c.http().get(`${V}/public/config`)).body.site.languages).toEqual(['en']);
    await flags({ languages: true }); await settle();
    expect((await c.http().get(`${V}/public/screens/${s.key}?lang=hi`)).body.widgets[0].props.title).toBe('नमस्ते');
    await c.http().put(`${V}/settings/site`).set(S()).send({ languages: ['en'], defaultLanguage: 'en' });
  }, 20000);

  it('data sources, master data, approvals, form alerts', async () => {
    const mkey = uniq('m');
    const t = await c.http().post(`${V}/master/types`).set(S()).send({ key: mkey, name: 'L' }).expect(201);
    await c.http().post(`${V}/master/types/${t.body.id}/records`).set(S()).send({ data: { name: 'Alpha' } }).expect(201);
    const ds = await c.http().post(`${V}/datasources`).set(S()).send({ name: uniq('d'), url: `master:${mkey}` }).expect(201);
    const s = await makeScreen(c, [{ type: 'list', props: { heading: 'x', titleKey: 'name', items: [{ title: 'typed' }] }, patch: { dataSourceId: ds.body.id } }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);
    const titles = async () => (await c.http().get(`${V}/public/screens/${s.key}`)).body.widgets[0].props.items.map((i: any) => i.title);
    expect(await titles()).toEqual(['Alpha']);

    await flags({ dataSources: false, masterData: false }); await settle();
    expect(await titles()).toEqual(['typed']);                                            // live data stops
    expect((await c.http().get(`${V}/datasources`).set(S())).status).toBe(404);
    expect((await c.http().get(`${V}/master/types`).set(S())).status).toBe(404);
    await flags({ dataSources: true, masterData: true }); await settle();
    expect(await titles()).toEqual(['Alpha']);                                            // nothing was lost

    const editor = await makeUser(c, 'editor', ['screens']);
    await flags({ approvals: true }); await settle();
    expect((await c.http().post(`${V}/screens/${s.id}/publish`).set(bearer(editor.token))).status).toBe(403);
    await flags({ approvals: false }); await settle();
    expect((await c.http().post(`${V}/screens/${s.id}/publish`).set(bearer(editor.token))).status).toBe(201);
    expect((await c.http().post(`${V}/screens/${s.id}/publish-request`).set(bearer(editor.token)).send({})).status).toBe(404);
  }, 40000);

  it('two-step and password reset: new setups and reset links stop, existing 2FA users stay protected', async () => {
    const u = await makeUser(c, 'admin');
    await flags({ twoFactor: false, passwordReset: false }); await settle();
    expect((await c.http().post(`${V}/auth/2fa/setup`).set(bearer(u.token))).status).toBe(404);
    expect((await c.http().post(`${V}/auth/forgot`).send({ email: u.email })).status).toBe(404);
    expect((await c.http().post(`${V}/auth/reset`).send({ token: 'x', password: 'Whatever123' })).status).toBe(404);
    await flags({ twoFactor: true, passwordReset: true }); await settle();
    expect((await c.http().post(`${V}/auth/2fa/setup`).set(bearer(u.token))).status).toBe(200);
  }, 20000);

  it('form alerts: no email or webhook while off, but the entry is still saved', async () => {
    const key = uniq('f');
    const f = await c.http().post(`${V}/forms`).set(S()).send({ key, name: key }).expect(201);
    await c.http().patch(`${V}/forms/${f.body.id}`).set(S()).send({ notifyEmails: 'team@test.local', webhookUrl: 'http://127.0.0.1:1/never' }).expect(200);
    await flags({ formNotifications: false }); await settle();
    const t = await c.http().post(`${V}/forms/${f.body.id}/test-notify`).set(S()).expect(200);
    expect(t.body).toEqual({ email: 'off', webhook: { status: 'off' } });
    await c.http().post(`${V}/public/forms/${key}/submit`).send({ name: 'Ann', email: 'a@b.co' }).expect(200);
    expect(await c.prisma.formSubmission.count({ where: { formId: f.body.id } })).toBe(1);
  }, 20000);
});

describe('legacy approval setting', () => {
  it('honours the old "require approval" site setting until the Features screen is saved', async () => {
    await c.prisma.setting.deleteMany({ where: { key: 'features' } });
    await c.prisma.setting.upsert({ where: { key: 'site' }, update: { value: JSON.stringify({ requireApproval: true }) }, create: { key: 'site', value: JSON.stringify({ requireApproval: true }) } });
    await waitForCache();
    expect((await c.http().get(`${V}/settings/runtime`).set(S())).body.features.approvals).toBe(true);
    await c.prisma.setting.update({ where: { key: 'site' }, data: { value: JSON.stringify({}) } });
  }, 20000);
});
