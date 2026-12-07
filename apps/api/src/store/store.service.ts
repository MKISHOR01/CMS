import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  OptionGroup, ProductCard, ProductDetail, RELEASES_STOCK, StoreOrderDto, StoreOrderItem, StoreOrderStatus, StoreSettings, NEEDS_REASON_STORE,
  availableStorePayments, canStoreTransition, computeStoreQuote, isOpenStoreOrder, priceLine, slugify, CUSTOMER_CAN_CANCEL, PaymentMethodKey,
} from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { parseJson } from '../common/json';
import { contains } from '../common/db';
import { Limiter } from '../common/limiter';

const safeImage = (v: unknown) => (typeof v === 'string' && /^(https?:\/\/|\/)\S{1,1000}$/i.test(v.trim()) ? v.trim() : null);
type History = StoreOrderDto['history'];
export interface CartLine { productId: string; qty: number; choices?: Record<string, string[]> }
/** Accepts only the shape a cart line may have; everything else the client sends is thrown away. */
export function cleanCart(lines: unknown): CartLine[] {
  if (!Array.isArray(lines) || lines.length === 0) throw new BadRequestException('Your cart is empty');
  if (lines.length > 100) throw new BadRequestException('Too many items');
  return lines.map((l: any) => {
    const choices: Record<string, string[]> = {};
    if (l?.choices && typeof l.choices === 'object' && !Array.isArray(l.choices)) {
      for (const k of Object.keys(l.choices).slice(0, 20)) { const v = l.choices[k]; if (Array.isArray(v)) choices[String(k).slice(0, 60)] = v.slice(0, 20).map((x) => String(x).slice(0, 60)); }
    }
    return { productId: String(l?.productId ?? '').slice(0, 40), qty: Number(l?.qty), choices };
  });
}

@Injectable()
export class StoreService {
  private placeLimit = new Limiter(10, 60 * 60_000); // orders per customer per hour
  constructor(private prisma: PrismaService, private settings: SettingsService) {}

  /* --------------------------------- public catalog --------------------------------- */
  private card = (p: any): ProductCard => ({
    id: p.id, slug: p.slug, name: p.name, image: p.image, price: p.price, comparePrice: p.comparePrice && p.comparePrice > p.price ? p.comparePrice : null,
    inStock: p.stock === null || p.stock > 0, hasOptions: parseJson<OptionGroup[]>(p.options, []).length > 0,
    category: p.category ? { name: p.category.name, slug: p.category.slug } : null,
  });
  async publicConfig() { const s = await this.settings.store(); return { symbol: s.symbol, taxPercent: s.taxPercent, shippingFlat: s.shippingFlat, freeShippingAbove: s.freeShippingAbove, minOrder: s.minOrder, maxQtyPerItem: s.maxQtyPerItem, paymentMethods: availableStorePayments(s).map((k) => ({ key: k, label: k === 'cod' ? 'Cash on delivery' : k })) }; }
  async categories() {
    const rows = await this.prisma.productCategory.findMany({ orderBy: [{ sort: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: { where: { active: true } } } } } });
    return rows.filter((c) => c._count.products > 0).map((c) => ({ id: c.id, slug: c.slug, name: c.name, count: c._count.products }));
  }
  async list(q: { q?: string; category?: string; sort?: string; page?: number; pageSize?: number; limit?: number }) {
    const pageSize = Math.min(Math.max(q.pageSize || q.limit || 24, 1), 60); const page = Math.max(q.page || 1, 1);
    const where: any = { active: true };
    if (q.category) where.category = { slug: q.category };
    if (q.q?.trim()) where.name = contains(q.q.trim().slice(0, 80));
    const orderBy: any = q.sort === 'price_asc' ? [{ price: 'asc' }] : q.sort === 'price_desc' ? [{ price: 'desc' }] : q.sort === 'newest' ? [{ createdAt: 'desc' }] : [{ featured: 'desc' }, { sort: 'asc' }, { createdAt: 'desc' }];
    const [rows, total] = await Promise.all([
      this.prisma.product.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize, include: { category: true } }),
      this.prisma.product.count({ where }),
    ]);
    return { items: rows.map(this.card), total, page, pageSize };
  }
  async detail(slug: string): Promise<ProductDetail> {
    const p = await this.prisma.product.findFirst({ where: { slug, active: true }, include: { category: true } });
    if (!p) throw new NotFoundException('Product not found');
    const s = await this.settings.store();
    return { ...this.card(p), description: p.description, images: parseJson<string[]>(p.images, []), sku: p.sku, options: parseJson<OptionGroup[]>(p.options, []), lowStock: p.stock !== null && p.stock > 0 && p.stock <= 5 ? p.stock : null, maxQty: p.stock === null ? s.maxQtyPerItem : Math.min(s.maxQtyPerItem, p.stock) };
  }

  /* ------------------------------------ pricing ------------------------------------ */
  /** Prices every line from the database. Client prices are never used. */
  private async price(lines: CartLine[], s: StoreSettings) {
    if (lines.length > s.maxLines) throw new BadRequestException(`You can order up to ${s.maxLines} different items at once`);
    const products = await this.prisma.product.findMany({ where: { id: { in: lines.map((l) => l.productId) } } });
    const byId = new Map(products.map((p) => [p.id, p]));
    const items: StoreOrderItem[] = []; const issues: string[] = []; const need = new Map<string, number>();
    for (const l of lines) {
      const p = byId.get(l.productId);
      if (!p || !p.active) throw new BadRequestException('An item in your cart is no longer available. Please remove it.');
      if (!Number.isInteger(l.qty) || l.qty < 1 || l.qty > s.maxQtyPerItem) throw new BadRequestException(`You can order 1 to ${s.maxQtyPerItem} of each item`);
      let priced;
      try { priced = priceLine({ name: p.name, price: p.price, options: parseJson<OptionGroup[]>(p.options, []) }, l.choices ?? {}); } catch (e) { throw new BadRequestException((e as Error).message); }
      items.push({ productId: p.id, name: p.name, image: p.image, qty: l.qty, unit: priced.unit, choices: priced.choices });
      need.set(p.id, (need.get(p.id) ?? 0) + l.qty);
    }
    for (const [id, qty] of need) { const p = byId.get(id)!; if (p.stock !== null && p.stock < qty) issues.push(p.stock === 0 ? `${p.name} is out of stock` : `Only ${p.stock} of ${p.name} left`); }
    const q = computeStoreQuote(items.map((i) => ({ unit: i.unit, qty: i.qty })), s);
    return { items, need, quote: { ...q, issues: [...q.issues, ...issues] } };
  }
  async quote(lines: CartLine[]) { const s = await this.settings.store(); const { items, quote } = await this.price(lines, s); return { items, ...quote }; }

  /* ----------------------------------- customer ----------------------------------- */
  private number() { return `ST-${randomBytes(4).toString('hex').toUpperCase()}`; }
  private out(o: any): StoreOrderDto {
    return {
      id: o.id, number: o.number, status: o.status, items: parseJson(o.items, []), subtotal: o.subtotal, shipping: o.shipping, tax: o.tax, total: o.total,
      paymentMethod: o.paymentMethod as PaymentMethodKey, paymentStatus: o.paymentStatus, address: parseJson(o.address, {} as any), note: o.note, cancelReason: o.cancelReason,
      carrier: o.carrier, trackingCode: o.trackingCode, placedAt: o.createdAt.toISOString(), history: parseJson<History>(o.history, []),
    };
  }
  async place(customerId: string, b: { lines: CartLine[]; addressId: string; paymentMethod: string; note?: string }) {
    if (!this.placeLimit.allowed(customerId)) throw new HttpException('You are ordering too quickly. Please wait a while.', HttpStatus.TOO_MANY_REQUESTS);
    const s = await this.settings.store();
    if (!availableStorePayments(s).includes(b.paymentMethod as PaymentMethodKey)) throw new BadRequestException('That payment method is not available');
    const address = await this.prisma.address.findFirst({ where: { id: b.addressId, customerId } });
    if (!address) throw new BadRequestException('Choose a delivery address');
    const open = await this.prisma.storeOrder.count({ where: { customerId, status: { in: ['placed', 'confirmed', 'packed', 'shipped'] } } });
    if (open >= s.maxOpenOrders) throw new BadRequestException(`You already have ${open} open orders. Please wait for some to be delivered.`);
    const { items, need, quote } = await this.price(b.lines, s);
    if (quote.issues.length) throw new BadRequestException(quote.issues);
    if (b.paymentMethod === 'cod' && quote.total > s.maxCodOrder) throw new BadRequestException('This order is too large for cash on delivery');
    const history: History = [{ status: 'placed', at: new Date().toISOString(), by: 'customer' }];
    const snapshot = { label: address.label, line1: address.line1, line2: address.line2, landmark: address.landmark, city: address.city, pincode: address.pincode, phone: address.phone };
    // Take the stock and create the order together. If any product ran out meanwhile, nothing is taken.
    const order = await this.prisma.$transaction(async (tx) => {
      for (const [id, qty] of need) {
        const p = await tx.product.findUnique({ where: { id }, select: { stock: true, name: true } });
        if (p && p.stock !== null) {
          const r = await tx.product.updateMany({ where: { id, stock: { gte: qty } }, data: { stock: { decrement: qty } } });
          if (!r.count) throw new ConflictException(`${p.name} just sold out. Please update your cart.`);
        }
      }
      return tx.storeOrder.create({ data: {
        number: this.number(), customerId, status: 'placed', items: JSON.stringify(items), subtotal: quote.subtotal, shipping: quote.shipping, tax: quote.tax, total: quote.total,
        paymentMethod: b.paymentMethod, paymentStatus: 'pending', address: JSON.stringify(snapshot), note: (b.note ?? '').trim().slice(0, 300) || null, history: JSON.stringify(history),
      } });
    });
    return this.out(order);
  }
  async mine(customerId: string) { return (await this.prisma.storeOrder.findMany({ where: { customerId }, orderBy: { createdAt: 'desc' }, take: 100 })).map((o) => this.out(o)); }
  async getMine(customerId: string, id: string) {
    const o = await this.prisma.storeOrder.findFirst({ where: { id, customerId } });
    if (!o) throw new NotFoundException('Order not found');
    return this.out(o);
  }
  async cancelMine(customerId: string, id: string) {
    const o = await this.prisma.storeOrder.findFirst({ where: { id, customerId } });
    if (!o) throw new NotFoundException('Order not found');
    if (!CUSTOMER_CAN_CANCEL.includes(o.status as StoreOrderStatus)) throw new ForbiddenException('This order has already been confirmed. Please contact us to cancel it.');
    return this.transition(id, 'cancelled', 'customer', 'Cancelled by the customer');
  }

  /* -------------------------------------- staff -------------------------------------- */
  async listOrders(q: { status?: string; q?: string; page?: number; pageSize?: number }) {
    const where: any = {};
    if (q.status) where.status = q.status;
    if (q.q?.trim()) where.OR = [{ number: contains(q.q.trim().slice(0, 40)) }, { customer: { phone: contains(q.q.trim().slice(0, 20)) } }];
    const pageSize = Math.min(Math.max(q.pageSize || 25, 1), 100); const page = Math.max(q.page || 1, 1);
    const [rows, total] = await Promise.all([
      this.prisma.storeOrder.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize, include: { customer: true } }),
      this.prisma.storeOrder.count({ where }),
    ]);
    return { total, page, pageSize, items: rows.map((o) => ({ ...this.out(o), customer: { id: o.customer.id, phone: o.customer.phone, name: o.customer.name } })) };
  }
  async changeStatus(id: string, to: StoreOrderStatus, by: string, opts: { reason?: string; carrier?: string; trackingCode?: string } = {}) {
    if (NEEDS_REASON_STORE.includes(to) && !opts.reason?.trim()) throw new BadRequestException('Please give a reason. The customer will see it.');
    return this.transition(id, to, by, opts.reason?.trim().slice(0, 300), { carrier: opts.carrier?.trim().slice(0, 60) || undefined, trackingCode: opts.trackingCode?.trim().slice(0, 80) || undefined });
  }
  /** Compare-and-set on the current status; stock goes back on the shelf in the same step when an order is cancelled or rejected. */
  private async transition(id: string, to: StoreOrderStatus, by: string, reason?: string, ship: { carrier?: string; trackingCode?: string } = {}) {
    const cur = await this.prisma.storeOrder.findUnique({ where: { id } });
    if (!cur) throw new NotFoundException('Order not found');
    const from = cur.status as StoreOrderStatus;
    if (!canStoreTransition(from, to)) throw new BadRequestException(`An order that is "${from}" cannot become "${to}"`);
    const history = [...parseJson<History>(cur.history, []), { status: to, at: new Date().toISOString(), by, ...(reason ? { reason } : {}) }];
    const data: any = { status: to, history: JSON.stringify(history) };
    if (RELEASES_STOCK.includes(to)) data.cancelReason = reason ?? null;
    if (to === 'shipped') Object.assign(data, ship);
    if (to === 'delivered' && cur.paymentMethod === 'cod') data.paymentStatus = 'paid'; // cash collected at the door
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.storeOrder.updateMany({ where: { id, status: from }, data });
      if (!r.count) throw new ConflictException('Someone else just changed this order. Please reload.');
      if (RELEASES_STOCK.includes(to)) {
        for (const it of parseJson<StoreOrderItem[]>(cur.items, [])) await tx.product.updateMany({ where: { id: it.productId, stock: { not: null } }, data: { stock: { increment: it.qty } } });
      }
    });
    return this.out((await this.prisma.storeOrder.findUnique({ where: { id } }))!);
  }
  openOrdersCount() { return this.prisma.storeOrder.count({ where: { status: { in: ['placed'] } } }); }

  /* --------------------------------- catalogue (staff) --------------------------------- */
  async adminCategories() { return this.prisma.productCategory.findMany({ orderBy: [{ sort: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: true } } } }); }
  private async uniqueSlug(table: 'product' | 'productCategory', name: string) {
    const base = slugify(name) || 'item';
    for (let i = 0; i < 50; i++) { const s = i ? `${base}-${i + 1}` : base; if (!(await (this.prisma[table] as any).findUnique({ where: { slug: s } }))) return s; }
    return `${base}-${randomBytes(3).toString('hex')}`;
  }
  async createCategory(name: string) { const n = String(name ?? '').trim().slice(0, 80); if (!n) throw new BadRequestException('Give the category a name'); return this.prisma.productCategory.create({ data: { name: n, slug: await this.uniqueSlug('productCategory', n) } }); }
  async updateCategory(id: string, b: { name?: string; sort?: number }) {
    const data: any = {};
    if (b.name !== undefined) { const n = b.name.trim().slice(0, 80); if (!n) throw new BadRequestException('Give the category a name'); data.name = n; }
    if (b.sort !== undefined) data.sort = b.sort;
    try { return await this.prisma.productCategory.update({ where: { id }, data }); } catch { throw new NotFoundException('Category not found'); }
  }
  async deleteCategory(id: string) { const r = await this.prisma.productCategory.deleteMany({ where: { id } }); if (!r.count) throw new NotFoundException('Category not found'); return { ok: true }; } // products stay, uncategorised
  private adminOut = (p: any) => ({ ...p, images: parseJson<string[]>(p.images, []), options: parseJson<OptionGroup[]>(p.options, []) });
  async adminProducts(q: { q?: string; page?: number; pageSize?: number }) {
    const pageSize = Math.min(Math.max(q.pageSize || 25, 1), 100); const page = Math.max(q.page || 1, 1);
    const where: any = q.q?.trim() ? { name: contains(q.q.trim().slice(0, 80)) } : {};
    const [rows, total] = await Promise.all([this.prisma.product.findMany({ where, orderBy: [{ createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize, include: { category: true } }), this.prisma.product.count({ where })]);
    return { items: rows.map(this.adminOut), total, page, pageSize };
  }
  private cleanProduct(b: any, partial: boolean) {
    const out: Record<string, any> = {}; const errors: string[] = [];
    if (!partial || b.name !== undefined) { const n = String(b.name ?? '').trim().slice(0, 160); if (!n) errors.push('Give the product a name'); out.name = n; }
    if (b.description !== undefined) out.description = String(b.description ?? '').trim().slice(0, 10000) || null;
    if (b.image !== undefined) out.image = safeImage(b.image);
    if (b.images !== undefined) out.images = JSON.stringify((Array.isArray(b.images) ? b.images : []).map(safeImage).filter(Boolean).slice(0, 12));
    if (b.sku !== undefined) out.sku = String(b.sku ?? '').trim().slice(0, 60) || null;
    const int = (k: string, label: string, lo: number, hi: number, nullable = false) => {
      if (b[k] === undefined) return;
      if (nullable && (b[k] === null || b[k] === '')) { out[k] = null; return; }
      if (!Number.isInteger(b[k]) || b[k] < lo || b[k] > hi) errors.push(`${label} must be a whole number from ${lo} to ${hi}`); else out[k] = b[k];
    };
    int('price', 'Price (paise)', 0, 1_000_000_000); int('comparePrice', 'Old price (paise)', 0, 1_000_000_000, true); int('stock', 'Stock', 0, 10_000_000, true); int('sort', 'Order', -1000, 1000);
    if (!partial && out.price === undefined) errors.push('Give the product a price');
    if (b.active !== undefined) out.active = b.active === true;
    if (b.featured !== undefined) out.featured = b.featured === true;
    if (b.categoryId !== undefined) out.categoryId = b.categoryId || null;
    if (b.options !== undefined) {
      const groups = Array.isArray(b.options) ? b.options : [];
      if (groups.length > 10) errors.push('At most 10 option groups');
      const clean = groups.slice(0, 10).map((g: any) => ({
        name: String(g?.name ?? '').trim().slice(0, 40), required: !!g?.required, multi: !!g?.multi, ...(g?.max ? { max: Math.max(1, Math.min(20, Number(g.max) || 1)) } : {}),
        choices: (Array.isArray(g?.choices) ? g.choices : []).slice(0, 30).map((c: any) => ({ name: String(c?.name ?? '').trim().slice(0, 40), price: Number.isInteger(c?.price) && c.price >= 0 && c.price <= 100_000_000 ? c.price : 0 })).filter((c: any) => c.name),
      }));
      if (clean.some((g: any) => !g.name || g.choices.length === 0)) errors.push('Every option group needs a name and at least one choice');
      out.options = JSON.stringify(clean);
    }
    if (errors.length) throw new BadRequestException(errors);
    return out;
  }
  async createProduct(b: any) {
    const data = this.cleanProduct(b, false);
    if (data.categoryId && !(await this.prisma.productCategory.findUnique({ where: { id: data.categoryId } }))) throw new BadRequestException('Category not found');
    return this.adminOut(await this.prisma.product.create({ data: { ...data, slug: await this.uniqueSlug('product', data.name) } as any }));
  }
  async updateProduct(id: string, b: any) {
    if (!(await this.prisma.product.findUnique({ where: { id } }))) throw new NotFoundException('Product not found');
    const data = this.cleanProduct(b, true);
    if (data.categoryId && !(await this.prisma.productCategory.findUnique({ where: { id: data.categoryId } }))) throw new BadRequestException('Category not found');
    return this.adminOut(await this.prisma.product.update({ where: { id }, data }));
  }
  /** Past orders keep their own copy of the item, so deleting a product never changes them. */
  async deleteProduct(id: string) { const r = await this.prisma.product.deleteMany({ where: { id } }); if (!r.count) throw new NotFoundException('Product not found'); return { ok: true }; }
}
