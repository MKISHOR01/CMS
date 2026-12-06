import { AddressDto, OptionGroup, OpeningHours, OrderDto, OrderItemSnapshot, OrderStatus, RestaurantCard, isOpenNow } from '@cms/shared';
import { parseJson } from '../common/json';

/** "Road distance" is longer than the straight line; fees and the delivery radius use this factor. */
export const ROAD_FACTOR = 1.25;

export const restaurantCard = (r: any, tz: string, extra: { distanceKm?: number | null; now?: Date } = {}): RestaurantCard => {
  const hours = parseJson<OpeningHours>(r.openingHours, {});
  const open = r.active && r.acceptingOrders && isOpenNow(hours, extra.now, tz);
  const d = extra.distanceKm ?? null;
  return {
    id: r.id, slug: r.slug, name: r.name, image: r.image, cuisines: parseJson<string[]>(r.cuisines, []), isVeg: r.isVeg,
    rating: Math.round(r.rating * 10) / 10, ratingCount: r.ratingCount, etaMinutes: r.prepMinutes + (d === null ? 10 : Math.ceil(d * 4)),
    costForTwo: r.costForTwo, open, minOrder: r.minOrder,
    ...(d === null ? {} : { distanceKm: Math.round(d * 10) / 10, deliverable: d <= r.deliveryRadiusKm }),
  };
};

export const addressDto = (a: any): AddressDto => ({
  id: a.id, label: a.label, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, pincode: a.pincode, lat: a.lat, lng: a.lng, phone: a.phone, isDefault: a.isDefault,
});

export const orderDto = (o: any): OrderDto => ({
  id: o.id, number: o.number, status: o.status as OrderStatus,
  restaurant: { id: o.restaurant.id, name: o.restaurant.name, slug: o.restaurant.slug, image: o.restaurant.image, phone: o.restaurant.phone },
  items: parseJson<OrderItemSnapshot[]>(o.items, []), subtotal: o.subtotal, deliveryFee: o.deliveryFee, tax: o.tax, tip: o.tip, total: o.total,
  paymentMethod: o.paymentMethod, paymentStatus: o.paymentStatus, address: parseJson(o.address, {} as any), note: o.note, cancelReason: o.cancelReason,
  placedAt: o.placedAt.toISOString(), etaMinutes: o.etaMinutes, history: parseJson(o.history, []),
});

/** Validates the option groups a restaurant attaches to a dish. Returns clean groups or a list of problems. */
export function sanitizeOptions(input: unknown): { value: OptionGroup[]; errors: string[] } {
  const errors: string[] = [];
  if (input === undefined || input === null) return { value: [], errors };
  if (!Array.isArray(input) || input.length > 8) return { value: [], errors: ['Use up to 8 option groups'] };
  const names = new Set<string>(); const out: OptionGroup[] = [];
  for (const g of input) {
    const name = String(g?.name ?? '').trim().slice(0, 60);
    if (!name) { errors.push('Every option group needs a name'); continue; }
    if (names.has(name.toLowerCase())) { errors.push(`"${name}" is used twice`); continue; }
    names.add(name.toLowerCase());
    if (!Array.isArray(g.choices) || !g.choices.length || g.choices.length > 20) { errors.push(`"${name}" needs 1 to 20 choices`); continue; }
    const cn = new Set<string>(); const choices = [];
    for (const c of g.choices) {
      const cname = String(c?.name ?? '').trim().slice(0, 60);
      const price = c?.price ?? 0;
      if (!cname) { errors.push(`A choice in "${name}" has no name`); continue; }
      if (cn.has(cname.toLowerCase())) { errors.push(`"${cname}" is repeated in "${name}"`); continue; }
      if (!Number.isInteger(price) || price < 0 || price > 1_000_000) { errors.push(`The price of "${cname}" must be a whole number of paise from 0 to 10,00,000`); continue; }
      cn.add(cname.toLowerCase()); choices.push({ name: cname, price });
    }
    const max = g.max === undefined || g.max === null ? undefined : Number(g.max);
    if (max !== undefined && (!Number.isInteger(max) || max < 1 || max > 20)) { errors.push(`"${name}": the most that can be chosen must be 1 to 20`); continue; }
    out.push({ name, required: !!g.required, multi: !!g.multi, ...(max ? { max } : {}), choices });
  }
  return { value: out, errors };
}

export const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/** Only relative paths or http(s) addresses may be stored as images. */
export const safeImage = (v: unknown): string | null => (typeof v === 'string' && /^(https?:\/\/|\/)\S{1,1000}$/i.test(v.trim()) ? v.trim() : null);
