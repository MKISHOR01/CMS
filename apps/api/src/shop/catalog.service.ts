import { Injectable, NotFoundException } from '@nestjs/common';
import { DEFAULT_COMMERCE, LatLng, MenuCategoryDto, OpeningHours, OptionGroup, RestaurantCard, RestaurantDetail, availablePaymentMethods, PAYMENT_METHODS, distanceKm, validLatLng } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { contains } from '../common/db';
import { parseJson } from '../common/json';
import { ROAD_FACTOR, restaurantCard } from './shop.util';

export interface ListQuery { q?: string; cuisine?: string; veg?: boolean; minRating?: number; sort?: string; lat?: number; lng?: number; page?: number; pageSize?: number; limit?: number }

@Injectable()
export class CatalogService {
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  async publicConfig() {
    const c = await this.settings.commerce();
    return {
      currency: c.currency, symbol: c.symbol, taxPercent: c.taxPercent, deliveryBaseFee: c.deliveryBaseFee, freeDeliveryAbove: c.freeDeliveryAbove,
      tipOptions: c.tipOptions, maxQtyPerItem: c.maxQtyPerItem, maxCodOrder: c.maxCodOrder,
      paymentMethods: availablePaymentMethods(c).map((key) => ({ key, label: PAYMENT_METHODS[key].label })),
    };
  }

  private from(q: ListQuery): LatLng | null { return q.lat !== undefined && q.lng !== undefined && validLatLng(q.lat, q.lng) ? { lat: q.lat, lng: q.lng } : null; }

  async list(q: ListQuery): Promise<{ items: RestaurantCard[]; total: number }> {
    const tz = (await this.settings.commerce()).timezone;
    const where: any = { active: true };
    if (q.veg) where.isVeg = true;
    if (q.minRating) where.rating = { gte: q.minRating };
    const and: any[] = [];
    if (q.cuisine) and.push({ cuisines: contains(`"${q.cuisine}"`) });
    if (q.q?.trim()) and.push({ OR: [{ name: contains(q.q.trim()) }, { cuisines: contains(q.q.trim()) }, { description: contains(q.q.trim()) }] });
    if (and.length) where.AND = and;
    const rows = await this.prisma.restaurant.findMany({ where, take: 500, orderBy: { createdAt: 'desc' } });
    const from = this.from(q);
    const now = new Date();
    let cards = rows.map((r) => {
      const d = from && r.lat !== null && r.lng !== null ? distanceKm(from, { lat: r.lat, lng: r.lng }) * ROAD_FACTOR : null;
      return { r, card: restaurantCard(r, tz, { distanceKm: d, now }) };
    });
    // restaurants that cannot reach this address are hidden when the position is known
    if (from) cards = cards.filter((x) => x.card.deliverable !== false);
    const byOpen = (a: { card: RestaurantCard }, b: { card: RestaurantCard }) => Number(b.card.open) - Number(a.card.open);
    const sorters: Record<string, (a: any, b: any) => number> = {
      rating: (a, b) => byOpen(a, b) || b.card.rating - a.card.rating || b.card.ratingCount - a.card.ratingCount,
      fastest: (a, b) => byOpen(a, b) || a.card.etaMinutes - b.card.etaMinutes,
      cheapest: (a, b) => byOpen(a, b) || a.card.costForTwo - b.card.costForTwo,
      newest: (a, b) => byOpen(a, b) || b.r.createdAt.getTime() - a.r.createdAt.getTime(),
    };
    cards.sort(sorters[q.sort ?? 'rating'] ?? sorters.rating);
    const total = cards.length;
    const size = Math.min(Math.max(q.limit ?? q.pageSize ?? 20, 1), 50);
    const page = Math.max(q.page ?? 1, 1);
    return { items: cards.slice((page - 1) * size, page * size).map((x) => x.card), total };
  }

  async detail(slug: string, q: { lat?: number; lng?: number } = {}): Promise<RestaurantDetail> {
    const tz = (await this.settings.commerce()).timezone;
    const r = await this.prisma.restaurant.findFirst({
      where: { slug, active: true },
      include: { categories: { orderBy: { sort: 'asc' }, include: { items: { orderBy: { sort: 'asc' } } } } },
    });
    if (!r) throw new NotFoundException('Restaurant not found');
    const from = this.from(q);
    const d = from && r.lat !== null && r.lng !== null ? distanceKm(from, { lat: r.lat, lng: r.lng }) * ROAD_FACTOR : null;
    const menu: MenuCategoryDto[] = r.categories.filter((c) => c.items.length).map((c) => ({
      id: c.id, name: c.name,
      items: c.items.map((i) => ({ id: i.id, name: i.name, description: i.description, image: i.image, price: i.price, isVeg: i.isVeg, available: i.available, bestseller: i.bestseller, options: parseJson<OptionGroup[]>(i.options, []) })),
    }));
    return { ...restaurantCard(r, tz, { distanceKm: d }), description: r.description, address: r.address, phone: r.phone, deliveryRadiusKm: r.deliveryRadiusKm, acceptingOrders: r.acceptingOrders, menu };
  }

  /** Dishes and restaurants matching a search. */
  async search(text: string, q: { lat?: number; lng?: number } = {}) {
    const t = text.trim();
    if (t.length < 2) return { restaurants: [], dishes: [] };
    const tz = (await this.settings.commerce()).timezone;
    const restaurants = (await this.list({ q: t, lat: q.lat, lng: q.lng, limit: 10 })).items;
    const dishes = await this.prisma.menuItem.findMany({
      where: { available: true, restaurant: { active: true }, OR: [{ name: contains(t) }, { description: contains(t) }] },
      include: { restaurant: true }, take: 20,
    });
    return {
      restaurants,
      dishes: dishes.map((i) => ({
        id: i.id, name: i.name, image: i.image, price: i.price, isVeg: i.isVeg,
        restaurant: { slug: i.restaurant.slug, name: i.restaurant.name, open: restaurantCard(i.restaurant, tz).open },
      })),
    };
  }

  /** Cuisines with pictures first, then any cuisine used by a restaurant that has no picture yet. */
  async cuisines(limit = 50) {
    const [rows, restaurants] = await Promise.all([
      this.prisma.cuisine.findMany({ orderBy: [{ sort: 'asc' }, { name: 'asc' }] }),
      this.prisma.restaurant.findMany({ where: { active: true }, select: { cuisines: true } }),
    ]);
    const used = new Set(restaurants.flatMap((r) => parseJson<string[]>(r.cuisines, [])));
    const out = rows.filter((c) => used.has(c.name)).map((c) => ({ name: c.name, image: c.image }));
    for (const n of Array.from(used).sort()) if (!rows.some((c) => c.name === n)) out.push({ name: n, image: null });
    return out.slice(0, limit);
  }

  /** For the home page sections ("restaurants" and "cuisines" widgets). */
  async widgetItems(type: 'restaurants' | 'cuisines', props: Record<string, any>) {
    if (type === 'cuisines') {
      const limit = Math.min(Math.max(Number(props.limit) || 12, 1), 30);
      return (await this.cuisines(limit)).map((c) => ({ title: c.name, image: c.image, cuisine: c.name }));
    }
    const limit = Math.min(Math.max(Number(props.limit) || 8, 1), 24);
    return (await this.list({ cuisine: props.cuisine || undefined, veg: !!props.vegOnly, sort: props.sort || 'rating', limit })).items;
  }
}
