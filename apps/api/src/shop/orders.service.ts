import { BadRequestException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  CUSTOMER_CANCELLABLE, CartLineInput, OptionGroup, OrderItemSnapshot, OrderStatus, ORDER_STATUSES, NEEDS_REASON, PaymentMethodKey,
  availablePaymentMethods, canTransition, computeQuote, distanceKm, formatMoney, isActiveOrder, isOpenNow, priceLine, validLatLng, OpeningHours, OrderDto,
} from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { Limiter } from '../common/limiter';
import { parseJson } from '../common/json';
import { LogsService } from '../logs/logs.service';
import { ROAD_FACTOR, orderDto } from './shop.util';

export interface Staff { email: string; role: string; permissions: string[]; restaurantId?: string | null }
const MAX_OPEN_ORDERS = 5;

@Injectable()
export class OrdersService {
  private placeLimit = new Limiter(10, 60 * 60_000); // orders per customer per hour
  constructor(private prisma: PrismaService, private settings: SettingsService, private logs: LogsService) {}

  /* ------------------------------ pricing (customer side) ------------------------------ */
  /**
   * Prices a cart from the DATABASE: the client only says which dishes, how many and which options.
   * Anything it claims about prices is ignored. Returns problems as `issues` (shown to the customer) instead of throwing.
   */
  async quote(input: { restaurantId: string; lines: CartLineInput[]; address?: { lat?: number | null; lng?: number | null }; tip?: number }) {
    const commerce = await this.settings.commerce();
    const issues: string[] = [];
    const restaurant = await this.prisma.restaurant.findUnique({ where: { id: input.restaurantId } });
    if (!restaurant || !restaurant.active) throw new NotFoundException('This restaurant is not available');

    if (!Array.isArray(input.lines) || !input.lines.length) throw new BadRequestException('Your cart is empty');
    if (input.lines.length > commerce.maxLines) throw new BadRequestException(`You can order up to ${commerce.maxLines} items at a time`);
    const ids = Array.from(new Set(input.lines.map((l) => String(l.itemId))));
    const dishes = await this.prisma.menuItem.findMany({ where: { id: { in: ids }, restaurantId: restaurant.id } });
    const byId = new Map(dishes.map((d) => [d.id, d]));

    const lines: { unit: number; qty: number }[] = []; const snapshot: OrderItemSnapshot[] = [];
    for (const l of input.lines) {
      const dish = byId.get(String(l.itemId));
      if (!dish) throw new BadRequestException('An item in your cart is not on this restaurant\'s menu any more');
      if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > commerce.maxQtyPerItem) throw new BadRequestException(`Quantity must be between 1 and ${commerce.maxQtyPerItem}`);
      if (!dish.available) { issues.push(`${dish.name} is not available right now`); continue; }
      try {
        const p = priceLine({ name: dish.name, price: dish.price, options: parseJson<OptionGroup[]>(dish.options, []) }, l.choices ?? {});
        lines.push({ unit: p.unit, qty: l.qty });
        snapshot.push({ itemId: dish.id, name: dish.name, isVeg: dish.isVeg, qty: l.qty, unit: p.unit, choices: p.choices });
      } catch (e) { throw new BadRequestException((e as Error).message); }
    }

    if (!isOpenNow(parseJson<OpeningHours>(restaurant.openingHours, {}), new Date(), commerce.timezone)) issues.push(`${restaurant.name} is closed right now`);
    else if (!restaurant.acceptingOrders) issues.push(`${restaurant.name} is not taking orders right now`);

    const a = input.address;
    const dist = a && validLatLng(a.lat, a.lng) && restaurant.lat !== null && restaurant.lng !== null
      ? distanceKm({ lat: a.lat as number, lng: a.lng as number }, { lat: restaurant.lat, lng: restaurant.lng }) * ROAD_FACTOR : null;
    const quote = computeQuote({ lines, distanceKm: dist, restaurant: { minOrder: restaurant.minOrder, deliveryRadiusKm: restaurant.deliveryRadiusKm }, commerce, tip: input.tip });
    return { ...quote, issues: [...issues, ...quote.issues], items: snapshot, restaurant, etaMinutes: restaurant.prepMinutes + (dist === null ? 10 : Math.ceil(dist * 4)), distanceKm: dist };
  }

  /* ------------------------------ placing an order ------------------------------ */
  async place(customerId: string, body: { restaurantId: string; lines: CartLineInput[]; addressId: string; paymentMethod: string; tip?: number; note?: string }): Promise<OrderDto> {
    const commerce = await this.settings.commerce();
    if (!this.placeLimit.allowed(customerId)) throw new HttpException('You are placing orders too quickly. Please wait a while.', HttpStatus.TOO_MANY_REQUESTS);

    const method = body.paymentMethod as PaymentMethodKey;
    if (!availablePaymentMethods(commerce).includes(method)) throw new BadRequestException('That payment method is not available. Please choose another.');

    const address = await this.prisma.address.findFirst({ where: { id: body.addressId, customerId } });
    if (!address) throw new BadRequestException('Choose a delivery address');
    const open = await this.prisma.order.count({ where: { customerId, status: { in: ORDER_STATUSES.filter(isActiveOrder) } } });
    if (open >= MAX_OPEN_ORDERS) throw new BadRequestException(`You already have ${MAX_OPEN_ORDERS} orders in progress. Please wait for one to finish.`);

    const q = await this.quote({ restaurantId: body.restaurantId, lines: body.lines, address, tip: body.tip });
    if (q.issues.length) throw new BadRequestException(q.issues);
    if (method === 'cod' && q.total > commerce.maxCodOrder) throw new BadRequestException(`Cash on delivery is available up to ${formatMoney(commerce.maxCodOrder, commerce.symbol)}. Please reduce your order.`);

    const snapshotAddress = { label: address.label, line1: address.line1, line2: address.line2, landmark: address.landmark, city: address.city, pincode: address.pincode, lat: address.lat, lng: address.lng, phone: address.phone };
    const now = new Date();
    let order: any;
    for (let attempt = 0; attempt < 5 && !order; attempt++) {
      const number = `KK${now.toISOString().slice(2, 10).replace(/-/g, '')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
      try {
        order = await this.prisma.order.create({
          data: {
            number, customerId, restaurantId: q.restaurant.id, status: 'placed', items: JSON.stringify(q.items),
            subtotal: q.subtotal, deliveryFee: q.deliveryFee, tax: q.tax, tip: q.tip, total: q.total, paymentMethod: method, paymentStatus: 'pending',
            address: JSON.stringify(snapshotAddress), note: body.note?.trim().slice(0, 300) || null, etaMinutes: q.etaMinutes,
            history: JSON.stringify([{ status: 'placed', at: now.toISOString(), by: 'customer' }]),
          },
          include: { restaurant: true },
        });
      } catch (e: any) { if (e?.code !== 'P2002') throw e; } // order number collision: try another
    }
    if (!order) throw new BadRequestException('Could not place the order. Please try again.');
    this.placeLimit.hit(customerId);
    await this.logs.write({ level: 'info', type: 'audit', action: 'order.placed', message: `Order ${order.number} placed (${formatMoney(order.total)})` });
    return orderDto(order);
  }

  /* ------------------------------ customer reads ------------------------------ */
  async listMine(customerId: string) {
    const rows = await this.prisma.order.findMany({ where: { customerId }, orderBy: { placedAt: 'desc' }, take: 50, include: { restaurant: true } });
    return rows.map(orderDto);
  }
  async getMine(customerId: string, id: string) {
    const o = await this.prisma.order.findFirst({ where: { id, customerId }, include: { restaurant: true } });
    if (!o) throw new NotFoundException('Order not found'); // somebody else's order looks exactly like a missing one
    return orderDto(o);
  }
  async cancelMine(customerId: string, id: string) {
    const o = await this.prisma.order.findFirst({ where: { id, customerId } });
    if (!o) throw new NotFoundException('Order not found');
    if (!CUSTOMER_CANCELLABLE.includes(o.status as OrderStatus)) throw new BadRequestException('The restaurant has already started on this order, so it cannot be cancelled here. Please call the restaurant.');
    return this.apply(o, 'cancelled', 'customer', 'Cancelled by customer');
  }

  /* ------------------------------ staff side ------------------------------ */
  /** Restaurant staff are fenced to their own restaurant. Everyone else with the Orders tab sees all. */
  private scope(staff: Staff): { restaurantId?: string } {
    if (staff.role === 'restaurant') { if (!staff.restaurantId) throw new ForbiddenException('Your account is not linked to a restaurant'); return { restaurantId: staff.restaurantId }; }
    return {};
  }

  async listForStaff(staff: Staff, q: { status?: string; restaurantId?: string; search?: string; page?: number; pageSize?: number; since?: string }) {
    const where: any = { ...this.scope(staff) };
    if (q.restaurantId && !where.restaurantId) where.restaurantId = q.restaurantId;
    if (q.status) { const list = q.status.split(',').filter((s) => (ORDER_STATUSES as readonly string[]).includes(s)); if (list.length) where.status = { in: list }; }
    if (q.since) { const d = new Date(q.since); if (!Number.isNaN(d.getTime())) where.placedAt = { gte: d }; }
    if (q.search?.trim()) where.OR = [{ number: { contains: q.search.trim().toUpperCase() } }, { customer: { phone: { contains: q.search.trim() } } }];
    const size = Math.min(Math.max(q.pageSize ?? 30, 1), 100); const page = Math.max(q.page ?? 1, 1);
    const [total, rows] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({ where, orderBy: { placedAt: 'desc' }, skip: (page - 1) * size, take: size, include: { restaurant: true, customer: true } }),
    ]);
    return { total, page, pageSize: size, items: rows.map((o) => ({ ...orderDto(o), customer: { name: o.customer.name, phone: o.customer.phone } })) };
  }

  async getForStaff(staff: Staff, id: string) {
    const o = await this.prisma.order.findFirst({ where: { id, ...this.scope(staff) }, include: { restaurant: true, customer: true } });
    if (!o) throw new NotFoundException('Order not found');
    return { ...orderDto(o), customer: { name: o.customer.name, phone: o.customer.phone } };
  }

  async changeStatus(staff: Staff, id: string, to: string, reason?: string, etaMinutes?: number) {
    if (!(ORDER_STATUSES as readonly string[]).includes(to)) throw new BadRequestException('Unknown status');
    const o = await this.prisma.order.findFirst({ where: { id, ...this.scope(staff) } });
    if (!o) throw new NotFoundException('Order not found');
    const target = to as OrderStatus;
    if (!canTransition(o.status as OrderStatus, target)) throw new BadRequestException(`An order that is "${o.status.replace(/_/g, ' ')}" cannot be changed to "${to.replace(/_/g, ' ')}"`);
    if (NEEDS_REASON.includes(target) && (reason ?? '').trim().length < 3) throw new BadRequestException('Please write the reason. The customer will see it.');
    if (etaMinutes !== undefined && (!Number.isInteger(etaMinutes) || etaMinutes < 5 || etaMinutes > 240)) throw new BadRequestException('Preparation time must be 5 to 240 minutes');
    const done = await this.apply(o, target, staff.email, reason?.trim(), etaMinutes);
    return done;
  }

  /** The one place an order's status changes. Appends to the history and settles cash on delivery. */
  private async apply(o: any, to: OrderStatus, by: string, reason?: string, etaMinutes?: number): Promise<OrderDto> {
    const history = parseJson<any[]>(o.history, []);
    history.push({ status: to, at: new Date().toISOString(), by, ...(reason ? { reason } : {}) });
    const updated = await this.prisma.order.updateMany({
      where: { id: o.id, status: o.status }, // only if nobody changed it in the meantime
      data: {
        status: to, history: JSON.stringify(history), ...(reason && NEEDS_REASON.includes(to) ? { cancelReason: reason } : {}),
        ...(etaMinutes ? { etaMinutes } : {}),
        ...(to === 'delivered' && o.paymentMethod === 'cod' ? { paymentStatus: 'paid' } : {}),
      },
    });
    if (!updated.count) throw new BadRequestException('This order was just changed by someone else. Please refresh.');
    await this.logs.write({ level: 'info', type: 'audit', userEmail: by.includes('@') ? by : undefined, action: 'order.status', message: `Order ${o.number}: ${o.status} -> ${to}` });
    return orderDto(await this.prisma.order.findUniqueOrThrow({ where: { id: o.id }, include: { restaurant: true } }));
  }

  async stats(staff: Staff) {
    const scope = this.scope(staff);
    const start = new Date(); start.setUTCHours(0, 0, 0, 0);
    const [today, active, delivered] = await Promise.all([
      this.prisma.order.count({ where: { ...scope, placedAt: { gte: start } } }),
      this.prisma.order.count({ where: { ...scope, status: { in: ORDER_STATUSES.filter(isActiveOrder) } } }),
      this.prisma.order.aggregate({ where: { ...scope, status: 'delivered', placedAt: { gte: start } }, _sum: { total: true }, _count: true }),
    ]);
    return { ordersToday: today, activeOrders: active, deliveredToday: delivered._count, revenueToday: delivered._sum.total ?? 0 };
  }
}
