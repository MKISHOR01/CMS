import { authenticator } from 'otplib';
import { Ctx, bearer, boot, makeUser, uniq } from './helpers';

const A = '/api/v1/auth';
let c: Ctx;
beforeAll(async () => { c = await boot(); });
afterAll(async () => { await c.app.close(); });

describe('login', () => {
  it('accepts good credentials and rejects bad ones the same way for unknown and known emails', async () => {
    const u = await makeUser(c, 'admin');
    const ok = await c.http().post(`${A}/login`).send({ email: u.email, password: u.password });
    expect(ok.status).toBe(200);
    expect(ok.body.user.permissions).toEqual(expect.arrayContaining(['content', 'media']));
    const wrong = await c.http().post(`${A}/login`).send({ email: u.email, password: 'nope-nope' });
    const ghost = await c.http().post(`${A}/login`).send({ email: 'ghost@test.local', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(ghost.body.message).toBe(wrong.body.message);
  });

  it('locks an account+IP after 5 wrong passwords, even for the right password afterwards', async () => {
    const u = await makeUser(c, 'admin');
    for (let i = 0; i < 5; i++) expect((await c.http().post(`${A}/login`).send({ email: u.email, password: 'wrong-wrong' })).status).toBe(401);
    const locked = await c.http().post(`${A}/login`).send({ email: u.email, password: u.password });
    expect(locked.status).toBe(429);
    expect(locked.body.message).toMatch(/Too many failed attempts/);
  });
});

describe('sessions', () => {
  it('rotates refresh tokens and treats reuse as theft (revokes everything)', async () => {
    const u = await makeUser(c, 'admin');
    const r1 = await c.http().post(`${A}/refresh`).send({ refreshToken: u.refresh });
    expect(r1.status).toBe(200);
    const reuse = await c.http().post(`${A}/refresh`).send({ refreshToken: u.refresh }); // the old one again
    expect(reuse.status).toBe(401);
    // the newer token and the original access token are dead too
    expect((await c.http().post(`${A}/refresh`).send({ refreshToken: r1.body.refreshToken })).status).toBe(401);
    expect((await c.http().get(`${A}/me`).set(bearer(u.token))).status).toBe(401);
  });

  it('logout revokes the refresh token', async () => {
    const u = await makeUser(c, 'admin');
    await c.http().post(`${A}/logout`).send({ refreshToken: u.refresh }).expect(200);
    expect((await c.http().post(`${A}/refresh`).send({ refreshToken: u.refresh })).status).toBe(401);
  });

  it('changing the password signs out other devices but keeps the current one', async () => {
    const u = await makeUser(c, 'admin');
    const r = await c.http().post(`${A}/password`).set(bearer(u.token)).send({ currentPassword: u.password, newPassword: 'BrandNew123' });
    expect(r.status).toBe(200);
    expect((await c.http().get(`${A}/me`).set(bearer(u.token))).status).toBe(401); // old token dead
    expect((await c.http().get(`${A}/me`).set(bearer(r.body.accessToken))).status).toBe(200); // new token works
    expect((await c.http().post(`${A}/login`).send({ email: u.email, password: 'BrandNew123' })).status).toBe(200);
    expect((await c.http().post(`${A}/password`).set(bearer(r.body.accessToken)).send({ currentPassword: 'wrong', newPassword: 'Another123' })).status).toBe(400);
  });

  it('a deactivated user loses access immediately', async () => {
    const u = await makeUser(c, 'admin');
    await c.http().patch(`/api/v1/users/${u.id}`).set(bearer(c.super)).send({ active: false }).expect(200);
    expect((await c.http().get(`${A}/me`).set(bearer(u.token))).status).toBe(401);
  });
});

describe('password reset by email', () => {
  it('sends a one-time link, never reveals whether an email exists, and ends old sessions', async () => {
    const u = await makeUser(c, 'admin');
    expect((await c.http().post(`${A}/forgot`).send({ email: 'nobody@test.local' })).body).toEqual({ ok: true });
    expect((await c.http().post(`${A}/forgot`).send({ email: u.email })).body).toEqual({ ok: true });

    // no SMTP in tests: the message is recorded in the logs instead of being sent
    const log = await c.prisma.log.findFirst({ where: { action: 'mail.not_sent', message: { contains: u.email } }, orderBy: { createdAt: 'desc' } });
    const text: string = JSON.parse(log!.meta!).text;
    const token = text.match(/token=([0-9a-f]+)/)![1];

    expect((await c.http().post(`${A}/reset`).send({ token: 'bad-token', password: 'Whatever123' })).status).toBe(400);
    await c.http().post(`${A}/reset`).send({ token, password: 'AfterReset123' }).expect(200);
    expect((await c.http().post(`${A}/reset`).send({ token, password: 'AgainAgain123' })).status).toBe(400); // single use
    expect((await c.http().get(`${A}/me`).set(bearer(u.token))).status).toBe(401);
    expect((await c.http().post(`${A}/login`).send({ email: u.email, password: 'AfterReset123' })).status).toBe(200);
  });
});

describe('two-step login (TOTP)', () => {
  it('requires the code after enabling, supports recovery codes once, and can be turned off', async () => {
    const u = await makeUser(c, 'admin');
    const setup = await c.http().post(`${A}/2fa/setup`).set(bearer(u.token)).expect(200);
    expect(setup.body.qr).toMatch(/^data:image\/png/);
    expect((await c.http().post(`${A}/2fa/enable`).set(bearer(u.token)).send({ code: '000000' })).status).toBe(400);
    const en = await c.http().post(`${A}/2fa/enable`).set(bearer(u.token)).send({ code: authenticator.generate(setup.body.secret) }).expect(200);
    expect(en.body.recoveryCodes).toHaveLength(8);

    const step1 = await c.http().post(`${A}/login`).send({ email: u.email, password: u.password });
    expect(step1.body.twoFactorRequired).toBe(true);
    expect(step1.body.accessToken).toBeUndefined();
    // a challenge token is not an access token
    expect((await c.http().get(`${A}/me`).set(bearer(step1.body.challengeToken))).status).toBe(401);

    expect((await c.http().post(`${A}/login/2fa`).send({ challengeToken: step1.body.challengeToken, code: '123456' })).status).toBe(401);
    const good = await c.http().post(`${A}/login/2fa`).send({ challengeToken: step1.body.challengeToken, code: authenticator.generate(setup.body.secret) });
    expect(good.status).toBe(200);
    expect(good.body.user.totpEnabled).toBe(true);

    const rc = en.body.recoveryCodes[0];
    const s2 = await c.http().post(`${A}/login`).send({ email: u.email, password: u.password });
    expect((await c.http().post(`${A}/login/2fa`).send({ challengeToken: s2.body.challengeToken, code: rc })).status).toBe(200);
    const s3 = await c.http().post(`${A}/login`).send({ email: u.email, password: u.password });
    expect((await c.http().post(`${A}/login/2fa`).send({ challengeToken: s3.body.challengeToken, code: rc })).status).toBe(401); // used up

    const fresh = good.body.accessToken;
    expect((await c.http().post(`${A}/2fa/disable`).set(bearer(fresh)).send({ password: 'wrong', code: authenticator.generate(setup.body.secret) })).status).toBe(400);
    await c.http().post(`${A}/2fa/disable`).set(bearer(fresh)).send({ password: u.password, code: authenticator.generate(setup.body.secret) }).expect(200);
    expect((await c.http().post(`${A}/login`).send({ email: u.email, password: u.password })).body.accessToken).toBeDefined();
  });

  it('stores the TOTP secret encrypted', async () => {
    const u = await makeUser(c, 'admin');
    const setup = await c.http().post(`${A}/2fa/setup`).set(bearer(u.token)).expect(200);
    const row = await c.prisma.user.findUnique({ where: { id: u.id } });
    expect(row!.totpSecret).toBeTruthy();
    expect(row!.totpSecret).not.toContain(setup.body.secret);
  });
});

it('unique helper does not collide', () => { expect(uniq()).not.toBe(uniq()); });
