import {
  DEFAULT_BOOKING_SETTINGS, addDays, canBookingTransition, generateSlots, sanitizeBookingSettings, todayIn, zonedToUtc,
} from '@cms/shared';
import { Ctx, bearer, boot, makeScreen, makeUser, uniq } from './helpers';
const V = '/api/v1';
let c: Ctx;
beforeAll(async () => {
  c = await boot();
  await c.http().put(`${V}/settings/bookings`).set(S()).send({ leadMinutes: 0, autoConfirm: true, cancelHoursBefore: 2, maxActivePerCustomer: 50 }).expect(200);
});
afterAll(async () => { await c.app.close(); });
const S = () => bearer(c.super);
let ipSeq = 1;
const ip = () => `10.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}.7`;
let phoneSeq = Math.floor(Math.random() * 9000) + 1000;
const newPhone = () => `98${String(phoneSeq++).padStart(4, '0')}${String(Math.floor(Math.random() * 9999)).padStart(4, '0')}`;
async function lastCode(phone: string) {
  const row = await c.prisma.log.findFirst({ where: { action: 'sms.not_sent', message: { contains: `+91${phone}` } }, orderBy: { createdAt: 'desc' } });
  return JSON.parse(row!.meta!).message.split(' ')[0] as string;
}
/** Signs in through the GENERIC account routes (not the shop's). */
async function customer() {
  const phone = newPhone();
  await c.http().post(`${V}/account/auth/otp`).set('X-Forwarded-For', ip()).send({ phone }).expect(200);
  const r = await c.http().post(`${V}/account/auth/verify`).set('X-Forwarded-For', ip()).send({ phone, code: await lastCode(phone), name: 'Asha' }).expect(200);
  return { token: r.body.token as string, id: r.body.customer.id as string };
}
const day = { open: '08:00', close: '20:00' };
const week = Object.fromEntries(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [day]]));
async function service(over: Record<string, unknown> = {}) {
  const r = await c.http().post(`${V}/bookings-admin/services`).set(S()).send({ name: uniq('Haircut '), durationMin: 60, price: 50000, capacity: 1, hours: week, ...over }).expect(201);
  return r.body as { id: string; slug: string };
}
const tomorrow = () => addDays(todayIn(DEFAULT_BOOKING_SETTINGS.timezone), 1);
const slotsOf = async (id: string, date = tomorrow()) => (await c.http().get(`${V}/bookings/services/${id}/slots?date=${date}`).expect(200)).body.slots as { startsAt: string; label: string; left: number }[];
const book = (token: string, serviceId: string, startsAt: string, extra: any = {}) => c.http().post(`${V}/bookings`).set(bearer(token)).send({ serviceId, startsAt, ...extra });

describe('booking rules (shared)', () => {
  const settings = { ...DEFAULT_BOOKING_SETTINGS, leadMinutes: 0 };
  const hours = { mon: [{ open: '09:00', close: '12:00' }] } as any;
  const NOW = new Date('2026-03-01T00:00:00Z'); // Sunday in India (05:30)
  it('converts business time to UTC', () => {
    expect(zonedToUtc('2026-03-02', '09:00', 'Asia/Kolkata').toISOString()).toBe('2026-03-02T03:30:00.000Z');
    expect(zonedToUtc('2026-07-01', '09:00', 'America/New_York').toISOString()).toBe('2026-07-01T13:00:00.000Z');
  });
  it('makes slots across opening hours, skipping full, past, too-soon and out-of-range ones', () => {
    const base = { date: '2026-03-02', hours, durationMin: 60, capacity: 1, settings, taken: [], now: NOW };
    expect(generateSlots(base).map((s) => s.label)).toEqual(['09:00', '10:00', '11:00']);
    const taken = [{ start: zonedToUtc('2026-03-02', '10:00', settings.timezone), end: zonedToUtc('2026-03-02', '11:00', settings.timezone) }];
    expect(generateSlots({ ...base, taken }).map((s) => s.label)).toEqual(['09:00', '11:00']);
    expect(generateSlots({ ...base, capacity: 2, taken })[1]).toMatchObject({ label: '10:00', left: 1 });
    expect(generateSlots({ ...base, settings: { ...settings, leadMinutes: 60 * 28 } }).map((s) => s.label)).toEqual(['10:00', '11:00']); // 09:00 is too soon
    expect(generateSlots({ ...base, date: '2026-02-28' })).toEqual([]);
    expect(generateSlots({ ...base, date: '2026-06-01' })).toEqual([]);
    expect(generateSlots({ ...base, date: 'nonsense' })).toEqual([]);
    expect(generateSlots({ ...base, date: '2026-03-03' })).toEqual([]); // closed Tuesday
    expect(generateSlots({ ...base, hours: { mon: [{ open: '22:00', close: '02:00' }] } as any })).toEqual([]); // ranges across midnight are ignored
  });
  it('validates settings and status moves', () => {
    expect(sanitizeBookingSettings({ leadMinutes: -1, timezone: 'Mars/Base', autoConfirm: 'yes' }).errors).toHaveLength(3);
    expect(sanitizeBookingSettings({}).value).toEqual(DEFAULT_BOOKING_SETTINGS);
    expect(canBookingTransition('pending', 'confirmed')).toBe(true);
    expect(canBookingTransition('cancelled', 'confirmed')).toBe(false);
    expect(canBookingTransition('completed', 'cancelled')).toBe(false);
  });
});

describe('visitor accounts (generic routes)', () => {
  it('signs in, reads and edits the profile, and signs out everywhere', async () => {
    const u = await customer();
    expect((await c.http().get(`${V}/account/me`).set(bearer(u.token)).expect(200)).body.name).toBe('Asha');
    expect((await c.http().patch(`${V}/account/me`).set(bearer(u.token)).send({ name: 'Asha K' }).expect(200)).body.name).toBe('Asha K');
    expect((await c.http().get(`${V}/account/me`)).status).toBe(401);
    await c.http().post(`${V}/account/logout-all`).set(bearer(u.token)).expect(200);
    expect((await c.http().get(`${V}/account/me`).set(bearer(u.token))).status).toBe(401);
  });
  it('a staff token is not a visitor token', async () => {
    expect((await c.http().get(`${V}/account/me`).set(S())).status).toBe(401);
  });
  it('the Visitor accounts switch turns the routes off', async () => {
    await c.http().put(`${V}/features`).set(S()).send({ features: { accounts: false } }).expect(200);
    try { expect((await c.http().post(`${V}/account/auth/otp`).send({ phone: '9876543210' })).status).toBe(404); }
    finally { await c.http().put(`${V}/features`).set(S()).send({ features: { accounts: true } }).expect(200); }
  });
});

describe('services (staff)', () => {
  it('needs the services tab; the bookings tab can read them', async () => {
    const none = await makeUser(c, 'admin', ['content']);
    expect((await c.http().get(`${V}/bookings-admin/services`).set(bearer(none.token))).status).toBe(403);
    const reader = await makeUser(c, 'admin', ['bookings']);
    expect((await c.http().get(`${V}/bookings-admin/services`).set(bearer(reader.token))).status).toBe(200);
    expect((await c.http().post(`${V}/bookings-admin/services`).set(bearer(reader.token)).send({ name: 'x' })).status).toBe(403);
    const editor = await makeUser(c, 'admin', ['services']);
    expect((await c.http().post(`${V}/bookings-admin/services`).set(bearer(editor.token)).send({ name: uniq('S') })).status).toBe(201);
  });
  it('validates the service and only lists active ones publicly', async () => {
    expect((await c.http().post(`${V}/bookings-admin/services`).set(S()).send({ name: '' })).status).toBe(400);
    expect((await c.http().post(`${V}/bookings-admin/services`).set(S()).send({ name: 'x', durationMin: 1 })).status).toBe(400);
    expect((await c.http().post(`${V}/bookings-admin/services`).set(S()).send({ name: 'x', hours: { mon: [{ open: '25:00', close: '26:00' }] } })).status).toBe(400);
    const s = await service();
    expect((await c.http().get(`${V}/bookings/services`).expect(200)).body.map((x: any) => x.id)).toContain(s.id);
    await c.http().patch(`${V}/bookings-admin/services/${s.id}`).set(S()).send({ active: false }).expect(200);
    expect((await c.http().get(`${V}/bookings/services`)).body.map((x: any) => x.id)).not.toContain(s.id);
    expect((await c.http().get(`${V}/bookings/services/${s.id}/slots?date=${tomorrow()}`)).status).toBe(404);
  });
});

describe('placing bookings', () => {
  it('lists slots, books one, and the slot disappears', async () => {
    const s = await service(); const u = await customer();
    const before = await slotsOf(s.id);
    expect(before).toHaveLength(12);
    const r = await book(u.token, s.id, before[3].startsAt, { note: 'Please be gentle' }).expect(201);
    expect(r.body).toMatchObject({ status: 'confirmed', service: { name: expect.any(String) }, note: 'Please be gentle', price: 50000 });
    expect((await slotsOf(s.id)).map((x) => x.startsAt)).not.toContain(before[3].startsAt);
    const mine = (await c.http().get(`${V}/bookings/mine`).set(bearer(u.token)).expect(200)).body;
    expect(mine).toHaveLength(1);
    expect(mine[0].whenLabel).toMatch(/\d{2}:\d{2}$/); // clock time in the business time zone
  });
  it('needs a visitor sign-in and refuses staff tokens', async () => {
    const s = await service(); const t = (await slotsOf(s.id))[0].startsAt;
    expect((await c.http().post(`${V}/bookings`).send({ serviceId: s.id, startsAt: t })).status).toBe(401);
    expect((await c.http().post(`${V}/bookings`).set(S()).send({ serviceId: s.id, startsAt: t })).status).toBe(401);
  });
  it('only accepts times the service really offers', async () => {
    const s = await service(); const u = await customer(); const first = (await slotsOf(s.id))[0].startsAt;
    const off = new Date(new Date(first).getTime() + 15 * 60_000).toISOString(); // 15 minutes off the grid
    expect((await book(u.token, s.id, off)).status).toBe(409);
    expect((await book(u.token, s.id, 'garbage')).status).toBe(400);
    expect((await book(u.token, s.id, new Date(Date.now() - 86_400_000).toISOString())).status).toBe(409); // the past
    expect((await book(u.token, s.id, new Date(Date.now() + 90 * 86_400_000).toISOString())).status).toBe(409); // too far ahead
    expect((await book(u.token, 'nope', first)).status).toBe(404);
  });
  it('capacity 1: the second person is refused; the same person cannot book twice', async () => {
    const s = await service(); const a = await customer(); const b = await customer(); const t = (await slotsOf(s.id))[2].startsAt;
    await book(a.token, s.id, t).expect(201);
    expect((await book(b.token, s.id, t)).status).toBe(409);
    expect((await book(a.token, s.id, t)).status).toBe(409);
  });
  it('capacity 2 takes two people, and parallel requests never oversell', async () => {
    const s = await service({ capacity: 2 }); const users = await Promise.all([1, 2, 3, 4, 5].map(() => customer())); const t = (await slotsOf(s.id))[4].startsAt;
    const results = await Promise.all(users.map((u) => book(u.token, s.id, t)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect((await slotsOf(s.id)).map((x) => x.startsAt)).not.toContain(t);
  });
  it('limits how many upcoming bookings one customer can hold', async () => {
    await c.http().put(`${V}/settings/bookings`).set(S()).send({ maxActivePerCustomer: 2 }).expect(200);
    try {
      const s = await service(); const u = await customer(); const slots = await slotsOf(s.id);
      await book(u.token, s.id, slots[0].startsAt).expect(201); await book(u.token, s.id, slots[1].startsAt).expect(201);
      expect((await book(u.token, s.id, slots[2].startsAt)).status).toBe(400);
    } finally { await c.http().put(`${V}/settings/bookings`).set(S()).send({ maxActivePerCustomer: 50 }).expect(200); }
  });
  it('a service with bookings cannot be deleted, only switched off', async () => {
    const s = await service(); const u = await customer();
    await book(u.token, s.id, (await slotsOf(s.id))[0].startsAt).expect(201);
    expect((await c.http().delete(`${V}/bookings-admin/services/${s.id}`).set(S())).status).toBe(400);
  });
});

describe('confirming and cancelling', () => {
  it('with confirmation on, staff confirm and complete; wrong moves are refused', async () => {
    await c.http().put(`${V}/settings/bookings`).set(S()).send({ autoConfirm: false }).expect(200);
    try {
      const s = await service(); const u = await customer(); const staff = await makeUser(c, 'admin', ['bookings']);
      const b = (await book(u.token, s.id, (await slotsOf(s.id))[0].startsAt).expect(201)).body;
      expect(b.status).toBe('pending');
      const st = (status: string, reason?: string) => c.http().post(`${V}/bookings-admin/bookings/${b.id}/status`).set(bearer(staff.token)).send({ status, reason });
      expect((await st('completed')).status).toBe(400);
      expect((await st('confirmed')).body.status).toBe('confirmed');
      expect((await st('completed')).body.status).toBe('completed');
      expect((await st('cancelled', 'x')).status).toBe(400);
      const list = await c.http().get(`${V}/bookings-admin/bookings?status=completed`).set(bearer(staff.token)).expect(200);
      expect(list.body.items.find((x: any) => x.id === b.id).customer.phone).toMatch(/^\+91/);
      const nope = await makeUser(c, 'admin', ['content']);
      expect((await c.http().post(`${V}/bookings-admin/bookings/${b.id}/status`).set(bearer(nope.token)).send({ status: 'confirmed' })).status).toBe(403);
    } finally { await c.http().put(`${V}/settings/bookings`).set(S()).send({ autoConfirm: true }).expect(200); }
  });
  it('staff cancelling needs a reason, the customer sees it, and the slot is free again', async () => {
    const s = await service(); const u = await customer(); const slots = await slotsOf(s.id);
    const b = (await book(u.token, s.id, slots[0].startsAt).expect(201)).body;
    const url = `${V}/bookings-admin/bookings/${b.id}/status`;
    expect((await c.http().post(url).set(S()).send({ status: 'cancelled' })).status).toBe(400);
    await c.http().post(url).set(S()).send({ status: 'cancelled', reason: 'Closed that day' }).expect(200);
    expect((await c.http().get(`${V}/bookings/mine`).set(bearer(u.token))).body[0]).toMatchObject({ status: 'cancelled', cancelReason: 'Closed that day', canCancel: false });
    expect((await slotsOf(s.id)).map((x) => x.startsAt)).toContain(slots[0].startsAt);
    await book(u.token, s.id, slots[0].startsAt).expect(201); // can book the freed slot again
  });
  it('customers cancel their own bookings in time, not others and not late ones', async () => {
    const s = await service(); const u = await customer(); const other = await customer(); const slots = await slotsOf(s.id, addDays(tomorrow(), 1));
    const b = (await book(u.token, s.id, slots[0].startsAt).expect(201)).body;
    expect((await c.http().post(`${V}/bookings/${b.id}/cancel`).set(bearer(other.token))).status).toBe(404);
    await c.http().post(`${V}/bookings/${b.id}/cancel`).set(bearer(u.token)).expect(200);
    expect((await c.http().post(`${V}/bookings/${b.id}/cancel`).set(bearer(u.token))).status).toBe(400);
    // too late: move a booking to start in 30 minutes, then try
    const late = (await book(u.token, s.id, slots[1].startsAt).expect(201)).body;
    await c.prisma.booking.update({ where: { id: late.id }, data: { startsAt: new Date(Date.now() + 30 * 60_000) } });
    expect((await c.http().post(`${V}/bookings/${late.id}/cancel`).set(bearer(u.token))).status).toBe(403);
  });
});

describe('module switch and page section', () => {
  it('bookableServices fills from active services and disappears when the switch is off', async () => {
    const s = await service();
    const page = await makeScreen(c, [{ type: 'bookableServices', props: { limit: 24 } }]);
    await c.http().post(`${V}/screens/${page.id}/publish`).set(S()).expect(201);
    const pub = await c.http().get(`${V}/public/screens/${page.key}`).expect(200);
    expect(pub.body.widgets[0].props.items.map((i: any) => i.id)).toContain(s.id);
    await c.http().put(`${V}/features`).set(S()).send({ features: { bookings: false } }).expect(200);
    try {
      expect((await c.http().get(`${V}/public/screens/${page.key}`)).body.widgets).toHaveLength(0);
      expect((await c.http().get(`${V}/bookings/services`)).status).toBe(404);
      expect((await c.http().get(`${V}/bookings-admin/services`).set(S())).status).toBe(404);
    } finally { await c.http().put(`${V}/features`).set(S()).send({ features: { bookings: true } }).expect(200); }
  });
  it('booking settings are super admin only and validated', async () => {
    const u = await makeUser(c, 'admin', ['settings', 'services', 'bookings']);
    expect((await c.http().put(`${V}/settings/bookings`).set(bearer(u.token)).send({ leadMinutes: 5 })).status).toBe(403);
    expect((await c.http().put(`${V}/settings/bookings`).set(S()).send({ maxDaysAhead: 0 })).status).toBe(400);
  });
});
