import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });

describe('analytics', () => {
  it('counts views and clicks without personal data, ignores junk, and reports totals', async () => {
    const s = await makeScreen(c, [{ type: 'banner' }]);
    const wid = s.widgetIds[0];
    const ev = (b: any) => c.http().post(`${V}/public/events`).send(b);
    for (let i = 0; i < 3; i++) await ev({ type: 'view', platform: 'web', screenKey: s.key }).expect(202);
    await ev({ type: 'view', platform: 'mobile', screenKey: s.key }).expect(202);
    for (let i = 0; i < 2; i++) await ev({ type: 'click', platform: 'web', screenKey: s.key, widgetId: wid, label: 'Shop now' }).expect(202);

    expect((await ev({ type: 'view', platform: 'web', screenKey: 'no-such-screen' })).body.ok).toBe(false); // unknown screen
    expect((await ev({ type: 'hack', platform: 'web', screenKey: s.key })).status).toBe(400);
    expect((await ev({ type: 'view', platform: 'web', screenKey: 'Bad Key!' })).status).toBe(400);
    expect((await ev({ type: 'click', platform: 'web', screenKey: s.key, label: 'x'.repeat(200) })).status).toBe(400);

    const sum = (await c.http().get(`${V}/analytics/summary?days=7`).set(S()).expect(200)).body;
    const row = sum.screens.find((x: any) => x.screenKey === s.key);
    expect(row).toMatchObject({ views: 4, clicks: 2 });
    expect(sum.items.find((i: any) => i.screenKey === s.key)).toMatchObject({ label: 'Shop now', clicks: 2 });
    expect(sum.platforms.mobile).toBeGreaterThanOrEqual(1);
    expect(sum.daily).toHaveLength(7);
    expect((await c.http().get(`${V}/analytics/summary?days=5`).set(S())).status).toBe(400);

    // only counters are stored: no ip/user columns exist
    const stored = await c.prisma.analyticsDaily.findFirst({ where: { screenKey: s.key } });
    expect(Object.keys(stored!).sort()).toEqual(['count', 'day', 'id', 'label', 'platform', 'screenKey', 'type', 'widgetId']);
  });

  it('is limited to people with the analytics tab', async () => {
    const no = await makeUser(c, 'admin');
    expect((await c.http().get(`${V}/analytics/summary?days=7`).set(bearer(no.token))).status).toBe(403);
    const yes = await makeUser(c, 'admin', ['analytics']);
    expect((await c.http().get(`${V}/analytics/summary?days=7`).set(bearer(yes.token))).status).toBe(200);
  });
});

describe('push notifications', () => {
  let expo: Server; const calls: any[][] = [];
  beforeAll(async () => {
    expo = createServer((req, res) => {
      let body = ''; req.on('data', (d) => (body += d));
      req.on('end', () => {
        const msgs = JSON.parse(body); calls.push(msgs);
        // behave like Expo: the token that contains "DEAD" has been uninstalled
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ data: msgs.map((m: any) => (m.to.includes('DEAD') ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: 'x' })) }));
      });
    });
    await new Promise<void>((r) => expo.listen(0, '127.0.0.1', r));
    process.env.EXPO_PUSH_URL = `http://127.0.0.1:${(expo.address() as AddressInfo).port}/send`;
  });
  afterAll(() => { expo.close(); delete process.env.EXPO_PUSH_URL; });

  const tok = (n: string) => `ExponentPushToken[${n.padEnd(12, 'x')}]`;
  const register = (b: any) => c.http().post(`${V}/public/push/register`).send(b);

  it('registers only real Expo tokens and de-duplicates devices', async () => {
    expect((await register({ token: 'not-a-token' })).status).toBe(400);
    expect((await register({ token: tok('alpha1'), platform: 'ios', lang: 'en' })).status).toBe(200);
    expect((await register({ token: tok('alpha1'), platform: 'ios', lang: 'hi' })).status).toBe(200); // same device, new language
    expect(await c.prisma.deviceToken.count({ where: { token: tok('alpha1') } })).toBe(1);
    expect((await c.prisma.deviceToken.findUnique({ where: { token: tok('alpha1') } }))!.lang).toBe('hi');
  });

  it('sends to everyone, removes dead devices, can target a language, and checks the target screen', async () => {
    await c.prisma.deviceToken.deleteMany({});
    await register({ token: tok('good1'), platform: 'android', lang: 'en' });
    await register({ token: tok('good2'), platform: 'ios', lang: 'hi' });
    await register({ token: tok('DEAD1'), platform: 'ios', lang: 'en' });
    const s = await makeScreen(c, [{ type: 'text' }]);
    await c.http().post(`${V}/screens/${s.id}/publish`).set(S()).expect(201);

    const admin = await makeUser(c, 'admin', ['push']);
    expect((await c.http().post(`${V}/push/send`).set(bearer(admin.token)).send({ title: 'Hi', body: 'Body', screenKey: 'nope' })).status).toBe(400);
    const r = await c.http().post(`${V}/push/send`).set(bearer(admin.token)).send({ title: 'Sale', body: 'Today only', screenKey: s.key }).expect(200);
    expect(r.body).toMatchObject({ devices: 3, sent: 2, failed: 1 });
    expect(calls[calls.length - 1][0]).toMatchObject({ title: 'Sale', data: { screenKey: s.key } });
    expect(await c.prisma.deviceToken.count({ where: { token: tok('DEAD1') } })).toBe(0); // pruned

    const hi = await c.http().post(`${V}/push/send`).set(bearer(admin.token)).send({ title: 'Namaste', body: 'Hindi only', lang: 'hi' }).expect(200);
    expect(hi.body).toMatchObject({ devices: 1, sent: 1 });
    const stats = (await c.http().get(`${V}/push`).set(bearer(admin.token)).expect(200)).body;
    expect(stats.devices).toBe(2);
    expect(stats.history[0].title).toBe('Namaste');
  });

  it('needs the push tab and cannot be spammed', async () => {
    const no = await makeUser(c, 'admin');
    expect((await c.http().post(`${V}/push/send`).set(bearer(no.token)).send({ title: 'x', body: 'y' })).status).toBe(403);
    const yes = await makeUser(c, 'admin', ['push']);
    let last = 0;
    for (let i = 0; i < 7; i++) last = (await c.http().post(`${V}/push/send`).set(bearer(yes.token)).send({ title: uniq('t'), body: 'b' })).status;
    expect(last).toBe(400);
  });
});
