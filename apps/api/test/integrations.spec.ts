import sharp from 'sharp';
import { INTEGRATIONS, IntegrationKey } from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });
const put = (key: IntegrationKey, values: Record<string, unknown>) => c.http().put(`${V}/integrations/${key}`).set(S()).send({ values });
const view = async (key: IntegrationKey) => (await c.http().get(`${V}/integrations`).set(S()).expect(200)).body.find((i: any) => i.key === key);
const field = (v: any, name: string) => v.fields.find((f: any) => f.name === name);
const featureStatus = async (key: string) => (await c.http().get(`${V}/features`).set(S()).expect(200)).body.items.find((i: any) => i.key === key);
const makePng = () => sharp({ create: { width: 8, height: 8, channels: 3, background: '#336699' } }).png().toBuffer();
const clear = async (key: IntegrationKey) => { await put(key, Object.fromEntries(INTEGRATIONS[key].fields.map((f) => [f.name, '']))); };
afterEach(async () => { for (const k of ['email', 'storage', 'push', 'urls'] as IntegrationKey[]) await clear(k); delete process.env.SMTP_HOST; });

describe('secrets', () => {
  it('are encrypted in the database and never returned, only "is it set"', async () => {
    await put('email', { host: 'smtp.example.com', user: 'mailer', password: 'S3cret-Passw0rd!' }).expect(200);
    const v = await view('email');
    expect(field(v, 'password')).toMatchObject({ secret: true, isSet: true, source: 'db' });
    expect(field(v, 'password').value).toBeUndefined();
    expect(field(v, 'host')).toMatchObject({ value: 'smtp.example.com', source: 'db' });
    expect(JSON.stringify(v)).not.toContain('S3cret');

    const raw = (await c.prisma.setting.findUnique({ where: { key: 'integration:email' } }))!.value;
    expect(raw).not.toContain('S3cret');
    expect(raw).toContain('"enc"');
    expect(raw).toContain('smtp.example.com'); // ordinary fields are plain text
  });

  it('keep the saved value when the field is left out, and are removed with an empty value', async () => {
    await put('email', { host: 'smtp.example.com', password: 'first-secret' }).expect(200);
    await put('email', { host: 'smtp2.example.com' }).expect(200); // password untouched
    expect(field(await view('email'), 'password').isSet).toBe(true);
    await put('email', { password: '' }).expect(200);
    expect(field(await view('email'), 'password').isSet).toBe(false);
  });

  it('storage keys and the Expo token are secret too', async () => {
    await put('storage', { secretAccessKey: 'aws-secret-key', accessKeyId: 'AKIAEXAMPLE' }).expect(200);
    await put('push', { expoAccessToken: 'expo-token-123' }).expect(200);
    const raw = (await c.prisma.setting.findMany({ where: { key: { startsWith: 'integration:' } } })).map((r) => r.value).join('');
    expect(raw).not.toContain('aws-secret-key');
    expect(raw).not.toContain('expo-token-123');
    expect(raw).toContain('AKIAEXAMPLE'); // the key id is not secret
  });
});

describe('precedence: saved value > server environment > built-in default', () => {
  it('shows where each value comes from', async () => {
    expect(field(await view('email'), 'host')).toMatchObject({ source: 'none', value: '' });
    expect(field(await view('email'), 'port')).toMatchObject({ source: 'default', value: 587 });
    process.env.SMTP_HOST = 'env-smtp.example.com';
    expect(field(await view('email'), 'host')).toMatchObject({ source: 'env', value: 'env-smtp.example.com' });
    await put('email', { host: 'db-smtp.example.com' }).expect(200);
    expect(field(await view('email'), 'host')).toMatchObject({ source: 'db', value: 'db-smtp.example.com' });
    await put('email', { host: '' }).expect(200); // removing the saved value falls back to the environment
    expect(field(await view('email'), 'host')).toMatchObject({ source: 'env' });
  });
});

describe('validation', () => {
  it.each([
    ['email', { port: 99999 }], ['email', { host: 'not a host!' }], ['email', { nope: 1 }],
    ['urls', { webUrl: 'example.com' }], ['urls', { webUrl: 'ftp://example.com' }],
    ['storage', { driver: 'dropbox' }], ['storage', { publicUrl: 'cdn' }], ['storage', { endpoint: 'file:///etc' }],
  ])('rejects %s %j', async (key, values) => { expect((await put(key as IntegrationKey, values as any)).status).toBe(400); });

  it('normalises addresses and rejects an unknown integration', async () => {
    await put('urls', { webUrl: 'https://www.example.com///' }).expect(200);
    expect(field(await view('urls'), 'webUrl').value).toBe('https://www.example.com');
    expect((await c.http().put(`${V}/integrations/bogus`).set(S()).send({ values: {} })).status).toBe(400);
  });

  it('is reachable by the super admin only', async () => {
    const admin = await makeUser(c, 'admin', ['settings']);
    expect((await c.http().put(`${V}/integrations/email`).set(bearer(admin.token)).send({ values: { host: 'x.example.com' } })).status).toBe(403);
    expect((await c.http().post(`${V}/integrations/email/test`).set(bearer(admin.token)).send({ to: 'a@b.co' })).status).toBe(403);
  });
});

describe('features report what is missing', () => {
  it('needs_setup until the email server exists, then ready; urls come from a default only until saved', async () => {
    expect(await featureStatus('passwordReset')).toMatchObject({ status: 'needs_setup', missing: [{ integration: 'email', field: 'host', required: true }] });
    expect(await featureStatus('approvals')).toMatchObject({ status: 'off' });
    await c.http().put(`${V}/features`).set(S()).send({ features: { approvals: true } });
    expect(await featureStatus('approvals')).toMatchObject({ status: 'attention' }); // email is recommended, not required
    expect((await featureStatus('previewLinks')).status).toBe('needs_setup');          // only the built-in localhost address
    await put('urls', { webUrl: 'https://www.example.com' });
    await put('email', { host: 'smtp.example.com' });
    for (const k of ['passwordReset', 'approvals', 'previewLinks', 'formNotifications']) expect((await featureStatus(k)).status).toBe('ready');
    await c.http().put(`${V}/features`).set(S()).send({ features: { approvals: false } });
  });
});

describe('the saved settings are really used', () => {
  it('preview links point at the saved website address', async () => {
    const s = await makeScreen(c, [{ type: 'text' }]);
    await put('urls', { webUrl: 'https://shop.example.com/' }).expect(200);
    const l = await c.http().post(`${V}/screens/${s.id}/preview-link`).set(S()).send({}).expect(201);
    expect(l.body.url).toMatch(/^https:\/\/shop\.example\.com\/preview\/[0-9a-f]+$/);
  });

  it('email goes through the saved server (a dead server is reported, not silently ignored)', async () => {
    const u = await makeUser(c, 'admin');
    await put('email', { host: '127.0.0.1', port: 1 }).expect(200); // nothing listens on port 1
    const t = await c.http().post(`${V}/integrations/email/test`).set(S()).send({ to: 'me@test.local' }).expect(200);
    expect(t.body.ok).toBe(false);
    expect(t.body.message).toMatch(/mail server said/i);

    await c.http().post(`${V}/auth/forgot`).send({ email: u.email }).expect(200);
    const log = await c.prisma.log.findFirst({ where: { action: 'mail.failed', message: { contains: u.email } }, orderBy: { createdAt: 'desc' } });
    expect(log).toBeTruthy(); // proves the real SMTP path ran instead of the log-only one
  });

  it('the email test explains when nothing is set up yet', async () => {
    const t = await c.http().post(`${V}/integrations/email/test`).set(S()).send({ to: 'me@test.local' }).expect(200);
    expect(t.body).toMatchObject({ ok: false });
    expect(t.body.message).toMatch(/No email server/);
    expect((await c.http().post(`${V}/integrations/email/test`).set(S()).send({ to: 'not-an-email' })).status).toBe(400);
  });
});

describe('image storage', () => {
  it('local storage passes the test; a half-filled S3 setup is reported and uploads fail clearly', async () => {
    expect((await c.http().post(`${V}/integrations/storage/test`).set(S()).expect(200)).body).toMatchObject({ ok: true, driver: 'local' });

    await put('storage', { driver: 's3' }).expect(200);
    const t = (await c.http().post(`${V}/integrations/storage/test`).set(S()).expect(200)).body;
    expect(t.ok).toBe(false);
    expect(t.message).toMatch(/no bucket/i);

    const png = await makePng();
    const up = await c.http().post(`${V}/uploads`).set(S()).attach('file', png, 'a.png');
    expect(up.status).toBe(400);
    expect(up.body.message).toMatch(/Could not save the image/);
  });

  it('files remember where they live, so switching storage never breaks old images', async () => {
    const png = await makePng();
    const up = await c.http().post(`${V}/uploads`).set(S()).attach('file', png, `keep-${uniq('i')}.png`).expect(201);
    const row = await c.prisma.mediaFile.findFirst({ where: { filename: up.body.url.split('/uploads/')[1] } });
    expect(row!.storage).toBe('local');

    await put('storage', { driver: 's3' }).expect(200);                   // switched (and not even working yet)
    await put('urls', { publicBaseUrl: 'https://api.example.com' }).expect(200);
    const list = await c.http().get(`${V}/media?pageSize=100`).set(S()).expect(200);
    const mine = list.body.items.find((m: any) => m.id === row!.id);
    expect(mine.url).toBe(`https://api.example.com/uploads/${row!.filename}`); // still served from local, now with the new base address
    await clear('storage');
  });
});
