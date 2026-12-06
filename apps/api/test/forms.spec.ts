import { createHmac } from 'crypto';
import { createServer, Server } from 'http';
import { AddressInfo } from 'net';
import { assertSafeUrl, isPrivateAddress } from '../src/common/safe-url';
import { Ctx, bearer, boot, makeUser, uniq } from './helpers';

const V = '/api/v1';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });
const S = () => ({ Authorization: `Bearer ${c.super}` });

const FIELDS = [
  { name: 'fullName', label: 'Full name', type: 'text', required: true, minLength: 2, maxLength: 40 },
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'age', label: 'Age', type: 'number', min: 18, max: 99 },
  { name: 'zip', label: 'ZIP', type: 'text', pattern: '^\\d{5}$', patternMessage: 'ZIP must be 5 digits' },
  { name: 'agree', label: 'Agree', type: 'checkbox', required: true, requiredMessage: 'You must agree' },
];
async function makeForm(extra: any = {}, fields: any[] = FIELDS) {
  const key = uniq('f');
  const f = await c.http().post(`${V}/forms`).set(S()).send({ key, name: key }).expect(201);
  await c.http().patch(`${V}/forms/${f.body.id}`).set(S()).send({ fields, ...extra }).expect(200);
  return { id: f.body.id as string, key };
}
const submit = (key: string, body: any) => c.http().post(`${V}/public/forms/${key}/submit`).send(body);
const good = { fullName: 'Ann Lee', email: 'a@b.co', age: '30', zip: '12345', agree: true };

describe('submitting', () => {
  it('validates on the server and returns field messages', async () => {
    const f = await makeForm();
    const r = await submit(f.key, { fullName: 'A', email: 'nope', age: 5, zip: '12' });
    expect(r.status).toBe(400);
    expect(r.body.errors).toMatchObject({ fullName: expect.stringMatching(/at least 2/), email: expect.stringMatching(/valid email/), age: expect.stringMatching(/at least 18/), zip: 'ZIP must be 5 digits', agree: 'You must agree' });
  });

  it('stores only configured fields, coerces numbers, and the entry is editable and exportable', async () => {
    const f = await makeForm();
    await submit(f.key, { ...good, evil: 'drop me', msg: '=cmd()' }).expect(200);
    const list = await c.http().get(`${V}/forms/${f.id}/submissions`).set(S()).expect(200);
    expect(list.body.items[0].data).toEqual({ fullName: 'Ann Lee', email: 'a@b.co', age: 30, zip: '12345', agree: true });
    expect(list.body.items[0].status).toBe('new');

    const sid = list.body.items[0].id;
    expect((await c.http().patch(`${V}/forms/${f.id}/submissions/${sid}`).set(S()).send({ data: { ...list.body.items[0].data, email: 'bad' } })).status).toBe(400);
    const ok = await c.http().patch(`${V}/forms/${f.id}/submissions/${sid}`).set(S()).send({ data: { ...list.body.items[0].data, fullName: '=HYPERLINK("x")' }, status: 'done', note: 'called' }).expect(200);
    expect(ok.body).toMatchObject({ status: 'done', note: 'called' });
    const csv = (await c.http().get(`${V}/forms/${f.id}/export`).set(S()).expect(200)).text;
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`); // spreadsheet formulas are neutralised
  });

  it('swallows honeypot bots and rate limits a flood', async () => {
    const f = await makeForm();
    expect((await submit(f.key, { ...good, _hp: 'bot' })).status).toBe(200);
    expect(await c.prisma.formSubmission.count({ where: { formId: f.id } })).toBe(0);
    let last = 0;
    for (let i = 0; i < 7; i++) last = (await submit(f.key, good)).status;
    expect(last).toBe(429);
  });

  it('hides disabled forms', async () => {
    const f = await makeForm();
    await c.http().patch(`${V}/forms/${f.id}`).set(S()).send({ enabled: false }).expect(200);
    expect((await c.http().get(`${V}/public/forms/${f.key}`)).status).toBe(404);
    expect((await submit(f.key, good)).status).toBe(404);
  });
});

describe('master data in forms', () => {
  it('takes choices from a master list, drops inactive ones, and blocks deleting a list that is in use', async () => {
    const key = uniq('m');
    const t = await c.http().post(`${V}/master/types`).set(S()).send({ key, name: 'Depts' }).expect(201);
    const recs = [];
    for (const n of ['Sales', 'Support', 'Legal']) recs.push((await c.http().post(`${V}/master/types/${t.body.id}/records`).set(S()).send({ data: { name: n } }).expect(201)).body.id);
    expect((await c.http().post(`${V}/master/types/${t.body.id}/records`).set(S()).send({ data: { name: 'sales' } })).status).toBe(400); // labels unique
    await c.http().patch(`${V}/master/records/${recs[2]}`).set(S()).send({ active: false }).expect(200);

    const f = await makeForm({}, [{ name: 'dept', label: 'Department', type: 'select', masterKey: key, required: true }]);
    expect((await c.http().get(`${V}/public/forms/${f.key}`)).body.fields[0].options).toEqual(['Sales', 'Support']);
    expect((await submit(f.key, { dept: 'Legal' })).status).toBe(400);  // inactive
    expect((await submit(f.key, { dept: 'Sales' })).status).toBe(200);
    expect((await c.http().delete(`${V}/master/types/${t.body.id}`).set(S())).body.message).toMatch(/Still used by/);

    const admin = await makeUser(c, 'admin', ['master']);
    expect((await c.http().post(`${V}/master/types/${t.body.id}/records`).set(bearer(admin.token)).send({ data: { name: 'Finance' } })).status).toBe(201);
    expect((await c.http().patch(`${V}/master/types/${t.body.id}`).set(bearer(admin.token)).send({ name: 'x' })).status).toBe(403);
  });
});

describe('notifications', () => {
  let hook: Server, port: number;
  const received: { headers: any; body: string }[] = [];
  beforeAll(async () => {
    hook = createServer((req, res) => {
      let body = ''; req.on('data', (d) => (body += d));
      req.on('end', () => { received.push({ headers: req.headers, body }); res.statusCode = 200; res.end('ok'); });
    });
    await new Promise<void>((r) => hook.listen(0, '127.0.0.1', r));
    port = (hook.address() as AddressInfo).port;
  });
  afterAll(() => { hook.close(); });
  const waitFor = async (fn: () => boolean) => { for (let i = 0; i < 40 && !fn(); i++) await new Promise((r) => setTimeout(r, 100)); };

  it('sends a signed webhook and an email for a new entry, and keeps the secret write-only', async () => {
    const f = await makeForm({ webhookUrl: `http://127.0.0.1:${port}/hook`, webhookSecret: 'shh-secret', notifyEmails: 'team@test.local, boss@test.local' });
    const got = await c.http().get(`${V}/forms/${f.id}`).set(S()).expect(200);
    expect(got.body.hasWebhookSecret).toBe(true);
    expect(got.body.webhookSecret).toBeUndefined();

    const before = received.length;
    await submit(f.key, good).expect(200);
    await waitFor(() => received.length > before);
    const hit = received[received.length - 1];
    expect(hit.headers['x-cms-event']).toBe('form.submitted');
    expect(hit.headers['x-cms-signature']).toBe(`sha256=${createHmac('sha256', 'shh-secret').update(hit.body).digest('hex')}`);
    expect(JSON.parse(hit.body)).toMatchObject({ event: 'form.submitted', form: { key: f.key }, values: { fullName: 'Ann Lee', age: 30 } });

    // no SMTP in tests, so the email is recorded in the logs
    let mailLog: any;
    for (let i = 0; i < 30 && !mailLog; i++) {
      mailLog = await c.prisma.log.findFirst({ where: { action: 'mail.not_sent', message: { contains: 'team@test.local' } }, orderBy: { createdAt: 'desc' } });
      if (!mailLog) await new Promise((r) => setTimeout(r, 100));
    }
    expect(JSON.parse(mailLog.meta).text).toContain('Full name: Ann Lee');
  });

  it('"test notification" reports what happened, and failures never lose the entry', async () => {
    const f = await makeForm({ webhookUrl: `http://127.0.0.1:${port}/hook`, notifyEmails: 'team@test.local' });
    const t = await c.http().post(`${V}/forms/${f.id}/test-notify`).set(S()).expect(200);
    expect(t.body).toMatchObject({ email: 'not_sent', webhook: { status: 'ok', code: 200 } });

    await c.http().patch(`${V}/forms/${f.id}`).set(S()).send({ webhookUrl: 'http://127.0.0.1:1/closed' }).expect(200);
    const bad = await c.http().post(`${V}/forms/${f.id}/test-notify`).set(S()).expect(200);
    expect(bad.body.webhook.status).toBe('failed');
    await submit(f.key, good).expect(200);
    expect(await c.prisma.formSubmission.count({ where: { formId: f.id } })).toBe(1);
  }, 20000);

  it('validates notification settings', async () => {
    const f = await makeForm();
    const patch = (b: any) => c.http().patch(`${V}/forms/${f.id}`).set(S()).send(b);
    expect((await patch({ notifyEmails: 'not-an-email' })).status).toBe(400);
    expect((await patch({ notifyEmails: 'a@b.co,b@b.co,c@b.co,d@b.co,e@b.co,f@b.co' })).status).toBe(400);
    expect((await patch({ webhookUrl: 'ftp://nope' })).status).toBe(400);
  });
});

describe('outgoing URL safety (SSRF)', () => {
  const env = { ...process.env };
  afterEach(() => { process.env.NODE_ENV = env.NODE_ENV; if (env.ALLOW_PRIVATE_URLS === undefined) delete process.env.ALLOW_PRIVATE_URLS; });

  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.9', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1'])('treats %s as private', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });
  it.each(['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700:4700::1111'])('treats %s as public', (ip) => { expect(isPrivateAddress(ip)).toBe(false); });

  it('refuses internal and non-http targets in production, allows them in development', async () => {
    process.env.NODE_ENV = 'production';
    for (const u of ['http://127.0.0.1/x', 'http://169.254.169.254/latest/meta-data', 'http://[::1]/x', 'http://localhost/x', 'file:///etc/passwd', 'ftp://example.com']) await expect(assertSafeUrl(u)).rejects.toThrow();
    await expect(assertSafeUrl('https://93.184.216.34/ok')).resolves.toBeInstanceOf(URL);
    process.env.NODE_ENV = 'development';
    await expect(assertSafeUrl('http://127.0.0.1:4000/x')).resolves.toBeInstanceOf(URL);
    process.env.NODE_ENV = 'production'; process.env.ALLOW_PRIVATE_URLS = 'true';
    await expect(assertSafeUrl('http://127.0.0.1/x')).resolves.toBeInstanceOf(URL);
  });
});
