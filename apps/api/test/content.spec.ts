import { Ctx, bearer, boot, makeScreen, makeUser } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });
const publish = (id: string) => c.http().post(`${V}/screens/${id}/publish`).set(S()).expect(201);
const pub = async (key: string, q = '') => (await c.http().get(`${V}/public/screens/${key}${q}`)).body;
const hour = 3600_000;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();

describe('scheduled content', () => {
  it('shows a widget only inside its start/end window', async () => {
    const s = await makeScreen(c, [
      { type: 'text', props: { text: 'always' } },
      { type: 'text', props: { text: 'future' }, patch: { startAt: iso(hour) } },
      { type: 'text', props: { text: 'expired' }, patch: { endAt: iso(-hour) } },
      { type: 'text', props: { text: 'live window' }, patch: { startAt: iso(-hour), endAt: iso(hour) } },
    ]);
    await publish(s.id);
    const texts = (await pub(s.key)).widgets.map((w: any) => w.props.text);
    expect(texts).toEqual(['always', 'live window']);
  });

  it('rejects an end time before the start time and can clear a schedule', async () => {
    const s = await makeScreen(c, [{ type: 'text' }]);
    const w = s.widgetIds[0];
    expect((await c.http().patch(`${V}/widgets/${w}`).set(S()).send({ startAt: iso(2 * hour), endAt: iso(hour) })).status).toBe(400);
    await c.http().patch(`${V}/widgets/${w}`).set(S()).send({ startAt: iso(hour) }).expect(200);
    await c.http().patch(`${V}/widgets/${w}`).set(S()).send({ startAt: null }).expect(200);
    await publish(s.id);
    expect((await pub(s.key)).widgets).toHaveLength(1);
  });

  it('applies to a content-only user too', async () => {
    const u = await makeUser(c, 'admin', ['content']);
    const s = await makeScreen(c, [{ type: 'text', props: { text: 'sale' } }]);
    await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(bearer(u.token)).send({ endAt: iso(-hour) }).expect(200);
    await publish(s.id);
    expect((await pub(s.key)).widgets).toHaveLength(0);
  });
});

describe('languages', () => {
  beforeAll(async () => { await c.http().put(`${V}/settings/site`).set(S()).send({ languages: ['en', 'hi'], defaultLanguage: 'en' }).expect(200); });
  afterAll(async () => { await c.http().put(`${V}/settings/site`).set(S()).send({ languages: ['en'], defaultLanguage: 'en' }); });

  it('serves translated content, falls back for blanks, and ignores unknown languages', async () => {
    const s = await makeScreen(c, [{ type: 'banner', props: { title: 'Welcome', subtitle: 'Hello there', image: '' } }]);
    await c.http().patch(`${V}/screens/${s.id}`).set(S()).send({ translations: { hi: { name: 'होम', title: 'स्वागत' } } }).expect(200);
    await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(S()).send({ translations: { hi: { title: 'स्वागत है', subtitle: '' } } }).expect(200);
    await publish(s.id);

    const en = await pub(s.key);
    expect(en.widgets[0].props.title).toBe('Welcome');
    const hi = await pub(s.key, '?lang=hi');
    expect(hi.widgets[0].props.title).toBe('स्वागत है');
    expect(hi.widgets[0].props.subtitle).toBe('Hello there'); // blank translation falls back
    expect(hi.title).toBe('स्वागत');
    expect((await pub(s.key, '?lang=fr')).widgets[0].props.title).toBe('Welcome'); // not enabled: default

    const cfg = (await c.http().get(`${V}/public/config?lang=hi`)).body;
    expect(cfg.site.languages).toEqual(['en', 'hi']);
  });

  it('rejects translations for languages that are not enabled and for non-content fields', async () => {
    const s = await makeScreen(c, [{ type: 'banner' }]);
    expect((await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(S()).send({ translations: { fr: { title: 'x' } } })).status).toBe(400);
    expect((await c.http().patch(`${V}/screens/${s.id}`).set(S()).send({ translations: { fr: { name: 'x' } } })).status).toBe(400);
    const r = await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(S()).send({ translations: { hi: { title: 'ok', titleKey: 'hack', style: 1 } } }).expect(200);
    expect(r.body.translations.hi).toEqual({ title: 'ok' });
  });
});

describe('draft preview links', () => {
  it('shows the unpublished draft behind an expiring, revocable link, never cached', async () => {
    const s = await makeScreen(c, [{ type: 'text', props: { text: 'live text' } }]);
    await publish(s.id);
    await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(S()).send({ props: { text: 'draft text' } });
    const link = await c.http().post(`${V}/screens/${s.id}/preview-link`).set(S()).send({ hours: 1 }).expect(201);
    const token = link.body.url.split('/preview/')[1];
    const prev = await c.http().get(`${V}/public/preview/${token}`).expect(200);
    expect(prev.body.widgets[0].props.text).toBe('draft text');
    expect(prev.headers['cache-control']).toBe('no-store');
    expect((await pub(s.key)).widgets[0].props.text).toBe('live text'); // public is unchanged

    expect((await c.http().get(`${V}/public/preview/not-a-real-token`)).status).toBe(404);
    await c.prisma.previewToken.update({ where: { token }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await c.http().get(`${V}/public/preview/${token}`)).status).toBe(404); // expired

    const l2 = await c.http().post(`${V}/screens/${s.id}/preview-link`).set(S()).send({}).expect(201);
    await c.http().delete(`${V}/screens/${s.id}/preview-links`).set(S()).expect(200);
    expect((await c.http().get(`${V}/public/preview/${l2.body.url.split('/preview/')[1]}`)).status).toBe(404); // revoked
  });
});

describe('approval workflow', () => {
  beforeAll(async () => { await c.http().put(`${V}/settings/site`).set(S()).send({ requireApproval: true }).expect(200); });
  afterAll(async () => { await c.http().put(`${V}/settings/site`).set(S()).send({ requireApproval: false }); });

  it('blocks direct publishing, publishes exactly the approved snapshot, and keeps a record', async () => {
    const editor = await makeUser(c, 'editor', ['screens']);
    const reviewer = await makeUser(c, 'admin', ['approvals']);
    const s = await makeScreen(c, [{ type: 'text', props: { text: 'v1' } }]);

    expect((await c.http().post(`${V}/screens/${s.id}/publish`).set(bearer(editor.token))).status).toBe(403);
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).status).toBe(404); // still unpublished

    const req = await c.http().post(`${V}/screens/${s.id}/publish-request`).set(bearer(editor.token)).send({ note: 'please check' }).expect(201);
    // the draft changes AFTER the request: the reviewer must still publish what they were shown
    await c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(bearer(editor.token)).send({ props: { text: 'v2 changed later' } }).expect(200);

    expect((await c.http().post(`${V}/approvals/${req.body.id}/approve`).set(bearer(editor.token))).status).toBe(403); // not an approver
    const pending = await c.http().get(`${V}/approvals?status=pending`).set(bearer(reviewer.token)).expect(200);
    expect(pending.body.some((r: any) => r.id === req.body.id && r.note === 'please check')).toBe(true);
    const detail = await c.http().get(`${V}/approvals/${req.body.id}`).set(bearer(reviewer.token)).expect(200);
    expect(detail.body.snapshot.widgets[0].props.text).toBe('v1');

    await c.http().post(`${V}/approvals/${req.body.id}/approve`).set(bearer(reviewer.token)).send({ note: 'ok' }).expect(200);
    expect((await pub(s.key)).widgets[0].props.text).toBe('v1');
    expect((await c.http().post(`${V}/approvals/${req.body.id}/approve`).set(bearer(reviewer.token))).status).toBe(400); // already decided

    const mine = await c.http().get(`${V}/screens/${s.id}/publish-requests`).set(bearer(editor.token)).expect(200);
    expect(mine.body[0]).toMatchObject({ status: 'approved', reviewedBy: reviewer.email });
  });

  it('lets a reviewer reject, supersedes older pending requests, and lets approvers publish directly', async () => {
    const editor = await makeUser(c, 'editor', ['screens']);
    const reviewer = await makeUser(c, 'admin', ['approvals', 'screens']);
    const s = await makeScreen(c, [{ type: 'text', props: { text: 'a' } }]);
    const r1 = await c.http().post(`${V}/screens/${s.id}/publish-request`).set(bearer(editor.token)).send({}).expect(201);
    const r2 = await c.http().post(`${V}/screens/${s.id}/publish-request`).set(bearer(editor.token)).send({}).expect(201);
    expect((await c.prisma.publishRequest.findUnique({ where: { id: r1.body.id } }))!.status).toBe('cancelled');
    await c.http().post(`${V}/approvals/${r2.body.id}/reject`).set(bearer(reviewer.token)).send({ note: 'not yet' }).expect(200);
    expect((await c.http().get(`${V}/public/screens/${s.key}`)).status).toBe(404);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(bearer(reviewer.token)).expect(201); // approvers skip the queue
    expect((await pub(s.key)).widgets[0].props.text).toBe('a');
  });
});

describe('site settings validation', () => {
  it('keeps the main language first, rejects bad codes, and only accepts a real boolean for approval', async () => {
    const put = (b: any) => c.http().put(`${V}/settings/site`).set(S()).send(b);
    expect((await put({ languages: ['en', 'Hindi!'] })).status).toBe(400);
    expect((await put({ defaultLanguage: 'EN' })).status).toBe(400);
    const r = await put({ languages: ['hi', 'en', 'hi', 'fr'], defaultLanguage: 'en' }).expect(200);
    expect(r.body.languages).toEqual(['en', 'hi', 'fr']);
    expect((await put({ requireApproval: 'yes' })).body.requireApproval).toBe(false);
    await put({ languages: ['en'], defaultLanguage: 'en' }).expect(200);
  });
});
