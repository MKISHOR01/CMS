/**
 * KK Shop (food delivery): rules shared by the API, the website, the dashboard and the app.
 * ALL money is an integer number of paise (1 rupee = 100 paise) so totals never drift by rounding.
 */

/* ---------------------------------- money ---------------------------------- */
/** 12345678 paise -> "₹1,23,456.78". Whole rupees drop the ".00". Indian digit grouping. */
export function formatMoney(paise: number, symbol = '₹'): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  const s = String(rupees);
  const grouped = s.length > 3 ? s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + s.slice(-3) : s;
  return `${neg ? '-' : ''}${symbol}${grouped}${rest ? '.' + String(rest).padStart(2, '0') : ''}`;
}
export const rupees = (n: number) => Math.round(n * 100);

/* ------------------------------- payment methods ------------------------------- */
export const PAYMENT_METHODS = {
  cod: { label: 'Cash on delivery', implemented: true },
  // Gateways are added later: an adapter is written, `implemented` becomes true, and a super admin switches it on.
  razorpay: { label: 'Razorpay (cards, UPI, wallets)', implemented: false },
  stripe: { label: 'Stripe (cards)', implemented: false },
} as const;
export type PaymentMethodKey = keyof typeof PAYMENT_METHODS;

/* ------------------------------- commerce settings ------------------------------- */
export interface CommerceSettings {
  currency: 'INR'; symbol: string;
  taxPercent: number;
  /** paise */ deliveryBaseFee: number;
  /** paise per km beyond the free distance */ deliveryPerKm: number;
  freeKm: number;
  /** orders at or above this get free delivery (paise, 0 = never) */ freeDeliveryAbove: number;
  /** largest cash-on-delivery order (paise) */ maxCodOrder: number;
  maxQtyPerItem: number; maxLines: number;
  tipOptions: number[];
  paymentMethods: Record<PaymentMethodKey, boolean>;
  timezone: string;
}
export const DEFAULT_COMMERCE: CommerceSettings = {
  currency: 'INR', symbol: '₹', taxPercent: 5, deliveryBaseFee: 3000, deliveryPerKm: 800, freeKm: 2, freeDeliveryAbove: 49900,
  maxCodOrder: 300000, maxQtyPerItem: 20, maxLines: 40, tipOptions: [0, 2000, 3000, 5000],
  paymentMethods: { cod: true, razorpay: false, stripe: false }, timezone: 'Asia/Kolkata',
};

/** Methods a customer can really use: switched on AND implemented. Cash on delivery only, for now. */
export const availablePaymentMethods = (c: CommerceSettings): PaymentMethodKey[] =>
  (Object.keys(PAYMENT_METHODS) as PaymentMethodKey[]).filter((k) => PAYMENT_METHODS[k].implemented && c.paymentMethods[k]);

export function sanitizeCommerce(input: unknown): { value: CommerceSettings; errors: string[] } {
  const errors: string[] = [];
  const d = DEFAULT_COMMERCE;
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  const num = (k: keyof CommerceSettings, label: string, lo: number, hi: number, int = true) => {
    if (i[k] === undefined) return d[k] as number;
    const v = i[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) { errors.push(`${label} must be ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`); return d[k] as number; }
    return v;
  };
  let tips = d.tipOptions;
  if (i.tipOptions !== undefined) {
    if (!Array.isArray(i.tipOptions) || i.tipOptions.length > 8 || i.tipOptions.some((t: unknown) => !Number.isInteger(t) || (t as number) < 0 || (t as number) > 100000)) errors.push('Tip options must be up to 8 amounts in paise');
    else tips = Array.from(new Set<number>(i.tipOptions)).sort((a, b) => a - b);
  }
  const methods = { ...d.paymentMethods };
  if (i.paymentMethods !== undefined) {
    if (typeof i.paymentMethods !== 'object' || i.paymentMethods === null) errors.push('Payment methods must be an object');
    else for (const k of Object.keys(PAYMENT_METHODS) as PaymentMethodKey[]) if (typeof i.paymentMethods[k] === 'boolean') methods[k] = i.paymentMethods[k];
  }
  let timezone = d.timezone;
  if (i.timezone !== undefined) {
    try { new Intl.DateTimeFormat('en', { timeZone: String(i.timezone) }); timezone = String(i.timezone); } catch { errors.push('Time zone is not valid, e.g. Asia/Kolkata'); }
  }
  const value: CommerceSettings = {
    currency: 'INR', symbol: d.symbol,
    taxPercent: num('taxPercent', 'Tax', 0, 40, false), deliveryBaseFee: num('deliveryBaseFee', 'Delivery base fee', 0, 100000),
    deliveryPerKm: num('deliveryPerKm', 'Delivery fee per km', 0, 50000), freeKm: num('freeKm', 'Free distance', 0, 50, false),
    freeDeliveryAbove: num('freeDeliveryAbove', 'Free delivery above', 0, 10000000), maxCodOrder: num('maxCodOrder', 'Largest cash order', 0, 100000000),
    maxQtyPerItem: num('maxQtyPerItem', 'Largest quantity per item', 1, 100), maxLines: num('maxLines', 'Largest number of items', 1, 100),
    tipOptions: tips, paymentMethods: methods, timezone,
  };
  if (!availablePaymentMethods(value).length) errors.push('At least one payment method that works must stay on (cash on delivery)');
  return { value, errors };
}

/* ---------------------------------- geography ---------------------------------- */
export interface LatLng { lat: number; lng: number }
/** Straight-line distance in km (haversine). Roads are longer, so fees use a small safety factor on the server. */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371, rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const validLatLng = (lat: unknown, lng: unknown) => typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

/* --------------------------------- opening hours --------------------------------- */
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type Day = (typeof DAYS)[number];
export interface TimeRange { open: string; close: string }
export type OpeningHours = Partial<Record<Day, TimeRange[]>>;
export const ALWAYS_OPEN: OpeningHours = Object.fromEntries(DAYS.map((d) => [d, [{ open: '00:00', close: '23:59' }]])) as OpeningHours;
const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function sanitizeHours(input: unknown): { value: OpeningHours; errors: string[] } {
  const errors: string[] = []; const out: OpeningHours = {};
  if (!input || typeof input !== 'object') return { value: { ...ALWAYS_OPEN }, errors: ['Opening hours must be an object'] };
  for (const d of DAYS) {
    const ranges = (input as any)[d];
    if (ranges === undefined) continue;
    if (!Array.isArray(ranges) || ranges.length > 4) { errors.push(`${d}: use up to 4 time ranges`); continue; }
    const clean: TimeRange[] = [];
    for (const r of ranges) {
      if (!r || !TIME_RE.test(r.open) || !TIME_RE.test(r.close)) { errors.push(`${d}: times must look like 09:30`); continue; }
      if (r.open === r.close) { errors.push(`${d}: open and close cannot be the same`); continue; }
      clean.push({ open: r.open, close: r.close });
    }
    out[d] = clean;
  }
  return { value: out, errors };
}

/** Is it open at `now` in `timeZone`? A range whose close is earlier than its open runs past midnight (22:00 to 02:00). */
export function isOpenNow(hours: OpeningHours, now: Date = new Date(), timeZone = 'Asia/Kolkata'): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const today = DAYS[['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'))];
  const yesterday = DAYS[(DAYS.indexOf(today) + 6) % 7];
  const t = Number(get('hour')) * 60 + Number(get('minute'));
  for (const r of hours[today] ?? []) {
    const o = mins(r.open), c = mins(r.close);
    if (o < c ? t >= o && t < c : t >= o) return true;
  }
  for (const r of hours[yesterday] ?? []) { // yesterday's late-night range still running after midnight
    const o = mins(r.open), c = mins(r.close);
    if (c < o && t < c) return true;
  }
  return false;
}

/* ---------------------------------- menu & cart ---------------------------------- */
export interface OptionChoice { name: string; /** extra paise */ price: number }
export interface OptionGroup { name: string; required?: boolean; multi?: boolean; max?: number; choices: OptionChoice[] }
export interface CartLineInput { itemId: string; qty: number; /** chosen choice names per group name */ choices?: Record<string, string[]> }

/** Price of one unit with its chosen options, plus the human-readable choice list. Throws a message safe to show the customer. */
export function priceLine(item: { name: string; price: number; options: OptionGroup[] }, picked: Record<string, string[]> = {}): { unit: number; choices: { group: string; name: string; price: number }[] } {
  let unit = item.price; const chosen: { group: string; name: string; price: number }[] = [];
  for (const g of item.options) {
    const names = picked[g.name] ?? [];
    if (g.required && !names.length) throw new Error(`Choose ${g.name} for ${item.name}`);
    if (!g.multi && names.length > 1) throw new Error(`Choose only one ${g.name} for ${item.name}`);
    if (g.max && names.length > g.max) throw new Error(`Choose at most ${g.max} for ${g.name}`);
    if (new Set(names).size !== names.length) throw new Error(`${g.name} has a repeated choice`);
    for (const n of names) {
      const c = g.choices.find((x) => x.name === n);
      if (!c) throw new Error(`"${n}" is not available for ${g.name}`);
      unit += c.price; chosen.push({ group: g.name, name: c.name, price: c.price });
    }
  }
  for (const k of Object.keys(picked)) if (!item.options.some((g) => g.name === k) && picked[k].length) throw new Error(`${item.name} has no option "${k}"`);
  return { unit, choices: chosen };
}

export interface QuoteInput {
  lines: { unit: number; qty: number }[];
  /** null when the address has no coordinates: only the base fee applies */ distanceKm: number | null;
  restaurant: { minOrder: number; deliveryRadiusKm: number };
  commerce: CommerceSettings; tip?: number;
}
export interface Quote { subtotal: number; deliveryFee: number; tax: number; tip: number; total: number; issues: string[] }

/** The one place totals are calculated. The API uses it for quotes AND for placing orders. */
export function computeQuote(q: QuoteInput): Quote {
  const issues: string[] = [];
  const subtotal = q.lines.reduce((s, l) => s + l.unit * l.qty, 0);
  if (subtotal < q.restaurant.minOrder) issues.push(`The minimum order here is ${formatMoney(q.restaurant.minOrder, q.commerce.symbol)}`);
  if (q.distanceKm !== null && q.distanceKm > q.restaurant.deliveryRadiusKm) issues.push(`This address is ${q.distanceKm.toFixed(1)} km away. This restaurant delivers up to ${q.restaurant.deliveryRadiusKm} km`);
  let deliveryFee: number;
  if (q.commerce.freeDeliveryAbove > 0 && subtotal >= q.commerce.freeDeliveryAbove) deliveryFee = 0;
  else deliveryFee = q.commerce.deliveryBaseFee + (q.distanceKm === null ? 0 : Math.ceil(Math.max(0, q.distanceKm - q.commerce.freeKm)) * q.commerce.deliveryPerKm);
  const tax = Math.round((subtotal * q.commerce.taxPercent) / 100);
  const tip = Math.max(0, Math.round(q.tip ?? 0));
  return { subtotal, deliveryFee, tax, tip, total: subtotal + deliveryFee + tax + tip, issues };
}

/* ---------------------------------- orders ---------------------------------- */
export const ORDER_STATUSES = ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled', 'rejected'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Order placed', accepted: 'Accepted by the restaurant', preparing: 'Being prepared', ready: 'Ready for pickup',
  out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled', rejected: 'Rejected by the restaurant',
};
/** Which status may follow which. Terminal states have no way out. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  placed: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [], cancelled: [], rejected: [],
};
export const canTransition = (from: OrderStatus, to: OrderStatus) => ORDER_TRANSITIONS[from]?.includes(to) ?? false;
/** Statuses where a customer may still cancel by themselves: only before the restaurant accepts. */
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['placed'];
export const isActiveOrder = (s: OrderStatus) => !['delivered', 'cancelled', 'rejected'].includes(s);
/** Statuses that need a written reason (the customer is told). */
export const NEEDS_REASON: OrderStatus[] = ['cancelled', 'rejected'];

/* ------------------------------ phone numbers ------------------------------ */
/** Indian mobile numbers: accepts "98765 43210", "+91 98765-43210", "09876543210" and returns "+919876543210", or null. */
export function normalizePhone(input: string): string | null {
  const digits = String(input ?? '').replace(/[^\d+]/g, '');
  const m = digits.match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? `+91${m[1]}` : null;
}

/** Page names the storefront uses. A CMS screen cannot take these keys, or it would be unreachable. */
export const RESERVED_SCREEN_KEYS = ['restaurants', 'restaurant', 'cart', 'checkout', 'orders', 'account', 'login', 'preview', 'search', 'api', 'uploads', '_next', 'admin-app'];

/* --------------------------- public shapes (website and app) --------------------------- */
export interface RestaurantCard {
  id: string; slug: string; name: string; image: string | null; cuisines: string[]; isVeg: boolean;
  rating: number; ratingCount: number; etaMinutes: number; costForTwo: number; open: boolean; minOrder: number;
  distanceKm?: number | null; deliverable?: boolean;
}
export interface MenuItemDto { id: string; name: string; description: string | null; image: string | null; price: number; isVeg: boolean; available: boolean; bestseller: boolean; options: OptionGroup[] }
export interface MenuCategoryDto { id: string; name: string; items: MenuItemDto[] }
export interface RestaurantDetail extends RestaurantCard { description: string | null; address: string; phone: string | null; deliveryRadiusKm: number; acceptingOrders: boolean; menu: MenuCategoryDto[] }
export interface AddressDto { id: string; label: string; line1: string; line2: string | null; landmark: string | null; city: string; pincode: string; lat: number | null; lng: number | null; phone: string | null; isDefault: boolean }
export interface OrderItemSnapshot { itemId: string; name: string; isVeg: boolean; qty: number; unit: number; choices: { group: string; name: string; price: number }[] }
export interface OrderDto {
  id: string; number: string; status: OrderStatus; restaurant: { id: string; name: string; slug: string; image: string | null; phone: string | null };
  items: OrderItemSnapshot[]; subtotal: number; deliveryFee: number; tax: number; tip: number; total: number;
  paymentMethod: PaymentMethodKey; paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  address: Omit<AddressDto, 'id' | 'isDefault'>; note: string | null; cancelReason: string | null;
  placedAt: string; etaMinutes: number | null; history: { status: OrderStatus; at: string; by: string; reason?: string }[];
}
