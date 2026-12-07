import { DAYS, OpeningHours } from './shop';
/**
 * Bookings: appointments, classes, tables, rentals. Pure rules shared by the API (authoritative) and the clients.
 * A bookable service has weekly hours, a duration and a capacity (how many people/bookings can share one slot).
 */
export interface BookingSettings {
  timezone: string;
  /** can't book a slot that starts sooner than this many minutes from now */
  leadMinutes: number;
  /** how far ahead people can book */
  maxDaysAhead: number;
  /** customers can cancel until this many hours before the start (0 = any time before it starts) */
  cancelHoursBefore: number;
  /** on: bookings are confirmed at once. off: staff confirm each one. */
  autoConfirm: boolean;
  /** upcoming active bookings one customer may hold */
  maxActivePerCustomer: number;
}
export const DEFAULT_BOOKING_SETTINGS: BookingSettings = { timezone: 'Asia/Kolkata', leadMinutes: 60, maxDaysAhead: 30, cancelHoursBefore: 2, autoConfirm: true, maxActivePerCustomer: 5 };

export function sanitizeBookingSettings(input: unknown): { value: BookingSettings; errors: string[] } {
  const d = DEFAULT_BOOKING_SETTINGS; const errors: string[] = [];
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  const int = (k: keyof BookingSettings, label: string, lo: number, hi: number) => {
    if (i[k] === undefined) return d[k] as number;
    const v = i[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) { errors.push(`${label} must be a whole number from ${lo} to ${hi}`); return d[k] as number; }
    return v;
  };
  let timezone = d.timezone;
  if (i.timezone !== undefined) { try { new Intl.DateTimeFormat('en', { timeZone: String(i.timezone) }); timezone = String(i.timezone); } catch { errors.push('Time zone is not valid, e.g. Asia/Kolkata'); } }
  const autoConfirm = i.autoConfirm === undefined ? d.autoConfirm : i.autoConfirm === true;
  if (i.autoConfirm !== undefined && typeof i.autoConfirm !== 'boolean') errors.push('Automatic confirmation must be on or off');
  return { value: { timezone, leadMinutes: int('leadMinutes', 'Minimum notice', 0, 60 * 24 * 14), maxDaysAhead: int('maxDaysAhead', 'Days ahead', 1, 365), cancelHoursBefore: int('cancelHoursBefore', 'Cancel notice', 0, 24 * 14), autoConfirm, maxActivePerCustomer: int('maxActivePerCustomer', 'Active bookings per customer', 1, 50) }, errors };
}

/* ------------------------------ status flow ------------------------------ */
export const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'no_show', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = { pending: 'Waiting for confirmation', confirmed: 'Confirmed', completed: 'Completed', no_show: 'Did not come', cancelled: 'Cancelled' };
export const BOOKING_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  pending: ['confirmed', 'cancelled'], confirmed: ['completed', 'no_show', 'cancelled'], completed: [], no_show: [], cancelled: [],
};
export const canBookingTransition = (from: BookingStatus, to: BookingStatus) => BOOKING_TRANSITIONS[from]?.includes(to) ?? false;
/** Statuses that hold a place in the schedule. */
export const holdsSlot = (s: BookingStatus) => s === 'pending' || s === 'confirmed';

/* ------------------------------- time zones ------------------------------- */
const pad = (n: number) => String(n).padStart(2, '0');
/** The UTC instant at which the wall clock in `timeZone` reads `date` (YYYY-MM-DD) `hhmm` (HH:MM). */
export function zonedToUtc(date: string, hhmm: string, timeZone: string): Date {
  const [y, mo, d] = date.split('-').map(Number); const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (t: number) => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(t));
    const g = (k: string) => Number(p.find((x) => x.type === k)!.value);
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - t;
  };
  let t = guess - offsetAt(guess);
  t = guess - offsetAt(t); // second pass settles dates next to a clock change
  return new Date(t);
}
/** Today's date (YYYY-MM-DD) on the wall clock of `timeZone`. */
export function todayIn(timeZone: string, now = new Date()): string {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const g = (k: string) => p.find((x) => x.type === k)!.value;
  return `${g('year')}-${g('month')}-${g('day')}`;
}
export const isDateString = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().startsWith(s);
export const addDays = (date: string, n: number) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };

/* --------------------------------- slots --------------------------------- */
export interface Slot { startsAt: string; endsAt: string; /** wall-clock label in the business time zone, e.g. "14:30" */ label: string; /** places left */ left: number }
export interface SlotInput {
  date: string; hours: OpeningHours; durationMin: number; capacity: number; settings: BookingSettings;
  /** bookings that hold a place on that day (status pending/confirmed) */
  taken: { start: Date; end: Date }[];
  now?: Date;
}
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
/**
 * Slots of one day. They start at the opening time and repeat every `durationMin` until the range closes
 * (a range must not cross midnight). Past slots, slots too soon, slots too far ahead and full slots are marked
 * unavailable by leaving them out. Returns [] for a bad date.
 */
export function generateSlots(i: SlotInput): Slot[] {
  const now = i.now ?? new Date(); const tz = i.settings.timezone;
  if (!isDateString(i.date) || i.durationMin < 5 || i.capacity < 1) return [];
  const today = todayIn(tz, now);
  if (i.date < today || i.date > addDays(today, i.settings.maxDaysAhead)) return [];
  const day = DAYS[new Date(`${i.date}T00:00:00Z`).getUTCDay()];
  const earliest = now.getTime() + i.settings.leadMinutes * 60_000;
  const out: Slot[] = [];
  for (const r of i.hours[day] ?? []) {
    const open = toMin(r.open), close = toMin(r.close);
    if (!(open < close)) continue;
    for (let s = open; s + i.durationMin <= close; s += i.durationMin) {
      const label = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
      const start = zonedToUtc(i.date, label, tz); const end = new Date(start.getTime() + i.durationMin * 60_000);
      if (start.getTime() < earliest) continue;
      const used = i.taken.filter((t) => t.start < end && t.end > start).length;
      if (used >= i.capacity) continue;
      out.push({ startsAt: start.toISOString(), endsAt: end.toISOString(), label, left: i.capacity - used });
    }
  }
  return out;
}

/* ------------------------------ public shapes ------------------------------ */
export interface BookableServiceDto { id: string; slug: string; name: string; description: string | null; image: string | null; durationMin: number; price: number; capacity: number }
export interface BookingDto {
  id: string; number: string; status: BookingStatus; startsAt: string; endsAt: string;
  service: { id: string; name: string; slug: string }; price: number; durationMin: number;
  note: string | null; cancelReason: string | null; contactName: string | null; canCancel: boolean;
  /** business time zone: show start times in this zone so everyone sees the same clock time */
  timezone: string;
  /** start time as text in the business time zone, e.g. "Tue, 3 Mar, 14:30" (for apps that cannot format dates themselves) */
  whenLabel: string;
  history: { status: BookingStatus; at: string; by: string; reason?: string }[];
}
