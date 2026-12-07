import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  BookableServiceDto, BookingDto, BookingStatus, OpeningHours, canBookingTransition, generateSlots, holdsSlot, isDateString, sanitizeHours, slugify, todayIn, zonedToUtc, addDays,
} from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { parseJson } from '../common/json';
import { Limiter } from '../common/limiter';

const safeImage = (v: unknown) => (typeof v === 'string' && /^(https?:\/\/|\/)\S{1,1000}$/i.test(v.trim()) ? v.trim() : null);
const NEEDS_REASON: BookingStatus[] = ['cancelled'];
type History = { status: BookingStatus; at: string; by: string; reason?: string }[];

@Injectable()
export class BookingsService {
  private placeLimit = new Limiter(10, 60 * 60_000); // bookings per customer per hour
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  /* ------------------------------ services (staff) ------------------------------ */
  private svcOut = (s: any) => ({ ...s, hours: parseJson<OpeningHours>(s.hours, {}) });
  async listServices() { return (await this.prisma.bookableService.findMany({ orderBy: [{ sort: 'asc' }, { name: 'asc' }], include: { _count: { select: { bookings: true } } } })).map(this.svcOut); }
  private cleanService(b: any, partial: boolean) {
    const out: Record<string, unknown> = {};
    const errors: string[] = [];
    if (!partial || b.name !== undefined) { const n = String(b.name ?? '').trim().slice(0, 120); if (!n) errors.push('Give the service a name'); out.name = n; }
    if (b.description !== undefined) out.description = String(b.description ?? '').trim().slice(0, 2000) || null;
    if (b.image !== undefined) out.image = safeImage(b.image);
    const int = (k: string, label: string, lo: number, hi: number) => {
      if (b[k] === undefined) { return; }
      if (!Number.isInteger(b[k]) || b[k] < lo || b[k] > hi) errors.push(`${label} must be a whole number from ${lo} to ${hi}`); else out[k] = b[k];
    };
    int('durationMin', 'Duration (minutes)', 5, 24 * 60); int('price', 'Price (paise)', 0, 100_000_000); int('capacity', 'Capacity', 1, 1000); int('sort', 'Order', -1000, 1000);
    if (b.active !== undefined) out.active = b.active === true;
    if (b.hours !== undefined) { const h = sanitizeHours(b.hours); if (h.errors.length) errors.push(...h.errors); else out.hours = JSON.stringify(h.value); }
    if (errors.length) throw new BadRequestException(errors);
    return out;
  }
  private async uniqueSlug(name: string) {
    const base = slugify(name) || 'service';
    for (let i = 0; i < 50; i++) { const s = i ? `${base}-${i + 1}` : base; if (!(await this.prisma.bookableService.findUnique({ where: { slug: s } }))) return s; }
    return `${base}-${randomBytes(3).toString('hex')}`;
  }
  async createService(b: any) {
    const data = this.cleanService(b, false);
    return this.svcOut(await this.prisma.bookableService.create({ data: { hours: '{}', ...data, name: data.name as string, slug: await this.uniqueSlug(data.name as string) } as any }));
  }
  async updateService(id: string, b: any) {
    if (!(await this.prisma.bookableService.findUnique({ where: { id } }))) throw new NotFoundException('Service not found');
    return this.svcOut(await this.prisma.bookableService.update({ where: { id }, data: this.cleanService(b, true) }));
  }
  async deleteService(id: string) {
    if (await this.prisma.booking.count({ where: { serviceId: id } })) throw new BadRequestException('This service has bookings. Switch it off instead of deleting it.');
    const r = await this.prisma.bookableService.deleteMany({ where: { id } });
    if (!r.count) throw new NotFoundException('Service not found');
    return { ok: true };
  }

  /* ------------------------------------ public ------------------------------------ */
  private pubSvc = (s: any): BookableServiceDto => ({ id: s.id, slug: s.slug, name: s.name, description: s.description, image: s.image, durationMin: s.durationMin, price: s.price, capacity: s.capacity });
  async publicServices(limit = 50) { return (await this.prisma.bookableService.findMany({ where: { active: true }, orderBy: [{ sort: 'asc' }, { name: 'asc' }], take: Math.min(limit, 100) })).map(this.pubSvc); }
  private async activeService(idOrSlug: string) {
    const s = await this.prisma.bookableService.findFirst({ where: { active: true, OR: [{ id: idOrSlug }, { slug: idOrSlug }] } });
    if (!s) throw new NotFoundException('Service not found');
    return s;
  }
  async publicService(idOrSlug: string) {
    const s = await this.activeService(idOrSlug); const cfg = await this.settings.bookings();
    return { ...this.pubSvc(s), hours: parseJson<OpeningHours>(s.hours, {}), timezone: cfg.timezone, maxDaysAhead: cfg.maxDaysAhead, today: todayIn(cfg.timezone) };
  }
  private async slotsFor(s: any, date: string, now = new Date()) {
    const cfg = await this.settings.bookings();
    const from = zonedToUtc(date, '00:00', cfg.timezone); const to = zonedToUtc(addDays(date, 1), '00:00', cfg.timezone);
    const held = await this.prisma.booking.findMany({ where: { serviceId: s.id, status: { in: ['pending', 'confirmed'] }, startsAt: { lt: to }, endsAt: { gt: from } }, select: { startsAt: true, endsAt: true } });
    return generateSlots({ date, hours: parseJson<OpeningHours>(s.hours, {}), durationMin: s.durationMin, capacity: s.capacity, settings: cfg, taken: held.map((h) => ({ start: h.startsAt, end: h.endsAt })), now });
  }
  async slots(idOrSlug: string, date: string) {
    if (!isDateString(date)) throw new BadRequestException('Choose a date');
    const s = await this.activeService(idOrSlug);
    return { date, timezone: (await this.settings.bookings()).timezone, slots: await this.slotsFor(s, date) };
  }

  /* ----------------------------------- customer ----------------------------------- */
  private number() { return `BK-${randomBytes(4).toString('hex').toUpperCase()}`; }
  private out(b: any, cfg: { cancelHoursBefore: number; timezone: string }, now = new Date()): BookingDto {
    const status = b.status as BookingStatus;
    return {
      id: b.id, number: b.number, status, startsAt: b.startsAt.toISOString(), endsAt: b.endsAt.toISOString(),
      service: { id: b.serviceId, name: b.serviceName, slug: b.service?.slug ?? '' }, price: b.price, durationMin: b.durationMin,
      note: b.note, cancelReason: b.cancelReason, contactName: b.contactName, timezone: cfg.timezone,
      whenLabel: new Intl.DateTimeFormat('en-GB', { timeZone: cfg.timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(b.startsAt),
      canCancel: holdsSlot(status) && b.startsAt.getTime() - now.getTime() >= cfg.cancelHoursBefore * 3_600_000,
      history: parseJson<History>(b.history, []),
    };
  }
  async place(customer: { id: string; name: string | null }, input: { serviceId: string; startsAt: string; note?: string; name?: string }) {
    if (!this.placeLimit.allowed(customer.id)) throw new BadRequestException('You are booking too quickly. Please wait a while.');
    const cfg = await this.settings.bookings();
    const s = await this.activeService(String(input.serviceId ?? ''));
    const start = new Date(input.startsAt);
    if (Number.isNaN(start.getTime())) throw new BadRequestException('Choose a time');
    // the time must be one of the slots the service really offers; anything else is refused
    const date = todayIn(cfg.timezone, start) ;
    const slot = (await this.slotsFor(s, date)).find((x) => x.startsAt === start.toISOString());
    if (!slot) throw new ConflictException('That time is no longer available. Please pick another.');
    const upcoming = await this.prisma.booking.count({ where: { customerId: customer.id, status: { in: ['pending', 'confirmed'] }, startsAt: { gt: new Date() } } });
    if (upcoming >= cfg.maxActivePerCustomer) throw new BadRequestException(`You already have ${upcoming} upcoming bookings. Cancel one or wait until it is done.`);
    if (await this.prisma.booking.findFirst({ where: { customerId: customer.id, serviceId: s.id, startsAt: start, status: { in: ['pending', 'confirmed'] } } })) throw new ConflictException('You have already booked this time.');
    const status: BookingStatus = cfg.autoConfirm ? 'confirmed' : 'pending';
    const history: History = [{ status, at: new Date().toISOString(), by: 'customer' }];
    // try each seat in turn; the database's unique index rejects a seat that someone else just took
    for (let seat = 1; seat <= s.capacity; seat++) {
      try {
        const b = await this.prisma.booking.create({ data: {
          number: this.number(), serviceId: s.id, customerId: customer.id, startsAt: start, endsAt: new Date(start.getTime() + s.durationMin * 60_000), seat, status,
          serviceName: s.name, price: s.price, durationMin: s.durationMin, contactName: (input.name ?? customer.name ?? '').trim().slice(0, 60) || null, note: (input.note ?? '').trim().slice(0, 500) || null, history: JSON.stringify(history),
        }, include: { service: true } });
        return this.out(b, cfg);
      } catch (e: any) { if (e?.code !== 'P2002') throw e; }
    }
    throw new ConflictException('Someone just took that time. Please pick another.');
  }
  async mine(customerId: string) {
    const cfg = await this.settings.bookings();
    return (await this.prisma.booking.findMany({ where: { customerId }, orderBy: { startsAt: 'desc' }, take: 100, include: { service: true } })).map((b) => this.out(b, cfg));
  }
  async cancelMine(customerId: string, id: string) {
    const cfg = await this.settings.bookings();
    const b = await this.prisma.booking.findFirst({ where: { id, customerId } });
    if (!b) throw new NotFoundException('Booking not found');
    if (!holdsSlot(b.status as BookingStatus)) throw new BadRequestException('This booking is already closed');
    if (b.startsAt.getTime() - Date.now() < cfg.cancelHoursBefore * 3_600_000) throw new ForbiddenException(`Bookings can be cancelled until ${cfg.cancelHoursBefore} hour(s) before they start. Please contact us.`);
    return this.transition(id, 'cancelled', 'customer', 'Cancelled by the customer', cfg);
  }

  /* -------------------------------------- staff -------------------------------------- */
  async listAll(q: { status?: string; date?: string; serviceId?: string; page?: number; pageSize?: number }) {
    const cfg = await this.settings.bookings();
    const where: any = {};
    if (q.status && ['pending', 'confirmed', 'completed', 'no_show', 'cancelled'].includes(q.status)) where.status = q.status;
    if (q.serviceId) where.serviceId = q.serviceId;
    if (q.date && isDateString(q.date)) where.startsAt = { gte: zonedToUtc(q.date, '00:00', cfg.timezone), lt: zonedToUtc(addDays(q.date, 1), '00:00', cfg.timezone) };
    const pageSize = Math.min(Math.max(q.pageSize || 25, 1), 100); const page = Math.max(q.page || 1, 1);
    const [rows, total] = await Promise.all([
      this.prisma.booking.findMany({ where, orderBy: { startsAt: q.date ? 'asc' : 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: { service: true, customer: true } }),
      this.prisma.booking.count({ where }),
    ]);
    return { total, page, pageSize, items: rows.map((b) => ({ ...this.out(b, cfg), customer: { id: b.customer.id, phone: b.customer.phone, name: b.customer.name } })) };
  }
  async changeStatus(id: string, to: BookingStatus, by: string, reason?: string) {
    const cfg = await this.settings.bookings();
    if (NEEDS_REASON.includes(to) && !reason?.trim()) throw new BadRequestException('Please give a reason. The customer will see it.');
    return this.transition(id, to, by, reason?.trim().slice(0, 300), cfg);
  }
  /** Compare-and-set on the current status, so two people acting at once cannot both succeed. */
  private async transition(id: string, to: BookingStatus, by: string, reason: string | undefined, cfg: { cancelHoursBefore: number; timezone: string }) {
    const cur = await this.prisma.booking.findUnique({ where: { id } });
    if (!cur) throw new NotFoundException('Booking not found');
    const from = cur.status as BookingStatus;
    if (!canBookingTransition(from, to)) throw new BadRequestException(`A booking that is "${from}" cannot become "${to}"`);
    const history = [...parseJson<History>(cur.history, []), { status: to, at: new Date().toISOString(), by, ...(reason ? { reason } : {}) }];
    const r = await this.prisma.booking.updateMany({ where: { id, status: from }, data: { status: to, history: JSON.stringify(history), ...(to === 'cancelled' ? { cancelReason: reason ?? null, seat: null } : {}) } });
    if (!r.count) throw new ConflictException('Someone else just changed this booking. Please reload.');
    return this.out(await this.prisma.booking.findUnique({ where: { id }, include: { service: true } }), cfg);
  }
}
