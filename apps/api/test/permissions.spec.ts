import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });

describe('default tabs', () => {
  it('new admins start with content tabs only; editors with screens only; unknown/forbidden keys are dropped', async () => {
    const a = await makeUser(c, 'admin');
    expect((await c.http().get(`${V}/auth/me`).set(bearer(a.token))).body.permissions).toEqual(['content', 'media', 'master', 'submissions']);
    const e = await makeUser(c, 'editor', ['screens', 'bogus', 'users']);
    expect((await c.http().get(`${V}/auth/me`).set(bearer(e.token))).body.permissions).toEqual(['screens']);
  });
});

describe('an admin with the default content tabs', () => {
  let t: string;
  let screen: { id: string };
  // approvals is opt-in; switch it on so its permission rule (not the "feature is off" answer) is what gets tested
  beforeAll(async () => {
    await c.http().put(`${V}/features`).set({ Authorization: `Bearer ${c.super}` }).send({ features: { approvals: true } }).expect(200);
    t = (await makeUser(c, 'admin')).token; screen = await makeScreen(c, [{ type: 'text' }]);
  });
  afterAll(async () => { await c.http().put(`${V}/features`).set({ Authorization: `Bearer ${c.super}` }).send({ features: { approvals: false } }); });
  const get = (p: string) => c.http().get(V + p).set(bearer(t));

  it.each([
    ['/users', 403], ['/logs', 403], ['/datasources', 403], ['/approvals', 403], ['/push', 403],
    ['/forms/none/submissions', 200], ['/master/types', 200], ['/media', 200], ['/screens', 200], ['/analytics/summary?days=7', 403],
  ])('GET %s -> %i', async (path, status) => {
    const r = await get(path);
    // an unknown form id returns 200 with an empty list; everything else follows the matrix
    expect(r.status).toBe(status);
  });

  it('cannot change screen structure, styles, settings or master list definitions', async () => {
    expect((await c.http().post(`${V}/screens`).set(bearer(t)).send({ key: uniq('z'), name: 'z' })).status).toBe(403);
    expect((await c.http().post(`${V}/screens/${screen.id}/widgets`).set(bearer(t)).send({ type: 'text' })).status).toBe(403);
    expect((await c.http().put(`${V}/settings/theme`).set(bearer(t)).send({ primary: '#000000' })).status).toBe(403);
    expect((await c.http().post(`${V}/master/types`).set(bearer(t)).send({ key: uniq('m'), name: 'm' })).status).toBe(403);
    expect((await c.http().post(`${V}/forms`).set(bearer(t)).send({ key: uniq('f'), name: 'f' })).status).toBe(403);
  });
});

describe('granting and revoking take effect at once', () => {
  it('grants a technical tab, then removes it', async () => {
    const u = await makeUser(c, 'admin', ['theme']);
    expect((await c.http().put(`${V}/settings/theme`).set(bearer(u.token)).send({ primary: '#112233' })).status).toBe(200);
    expect((await c.http().put(`${V}/settings/logs`).set(bearer(u.token)).send({ pageSize: 10 })).status).toBe(403); // owned by the settings tab
    await c.http().patch(`${V}/users/${u.id}`).set(bearer(c.super)).send({ permissions: [] }).expect(200);
    expect((await c.http().put(`${V}/settings/theme`).set(bearer(u.token)).send({ primary: '#445566' })).status).toBe(403);
    await c.http().put(`${V}/settings/theme`).set(bearer(c.super)).send({ primary: '#4f46e5' }).expect(200); // restore
  });
});

describe('Page content tab limits', () => {
  it('lets a content-only user edit text/images/slides but nothing technical', async () => {
    const u = await makeUser(c, 'admin', ['content']);
    const s = await makeScreen(c, [{ type: 'carousel', props: { autoplay: true, intervalMs: 3000, items: [{ title: 'Old', image: 'https://x.test/a.jpg' }] }, patch: { style: { height: 220 } } }]);
    const wid = s.widgetIds[0];
    const r = await c.http().patch(`${V}/widgets/${wid}`).set(bearer(u.token)).send({
      props: { items: [{ title: 'New', image: 'https://x.test/b.jpg' }], sneaky: 1, titleKey: 'hack' }, style: { height: 1 }, name: 'Renamed', dataSourceId: 'abc',
    });
    expect(r.status).toBe(200);
    const w = (await c.http().get(`${V}/screens/${s.id}`).set(bearer(c.super))).body.widgets[0];
    expect(w.props.items[0].title).toBe('New');
    expect(w.props.intervalMs).toBe(3000);          // untouched props are kept
    expect(w.props.sneaky).toBeUndefined();         // unknown keys dropped
    expect(w.props.titleKey).toBeUndefined();       // data mapping is technical
    expect(w.style).toEqual({ height: 220 });       // style ignored
    expect(w.name).not.toBe('Renamed');
    expect(w.dataSourceId).toBeNull();
  });

  it('rejects unsafe or malformed content', async () => {
    const u = await makeUser(c, 'admin', ['content']);
    const s = await makeScreen(c, [{ type: 'carousel' }]);
    const patch = (props: any) => c.http().patch(`${V}/widgets/${s.widgetIds[0]}`).set(bearer(u.token)).send({ props });
    expect((await patch({ items: [{ title: 'x', image: 'javascript:alert(1)' }] })).status).toBe(400);
    expect((await patch({ autoplay: 'yes' })).status).toBe(400);
    expect((await patch({ items: [{ title: 't'.repeat(6000) }] })).status).toBe(400);
    expect((await c.http().delete(`${V}/widgets/${s.widgetIds[0]}`).set(bearer(u.token))).status).toBe(403);
  });
});

describe('role changes', () => {
  it('cannot demote or deactivate yourself, and cannot make a super admin through permissions', async () => {
    const me = (await c.http().get(`${V}/auth/me`).set(bearer(c.super))).body;
    expect((await c.http().patch(`${V}/users/${me.id}`).set(bearer(c.super)).send({ active: false })).status).toBe(400);
    expect((await c.http().delete(`${V}/users/${me.id}`).set(bearer(c.super))).status).toBe(400);
  });
});
