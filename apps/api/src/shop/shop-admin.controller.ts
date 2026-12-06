import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsNumber, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { OpeningHours, ALWAYS_OPEN, sanitizeHours, validLatLng } from '@cms/shared';
import { CurrentUser, JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { Feature } from '../features/feature.guard';
import { parseJson, toJson } from '../common/json';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService, Staff } from './orders.service';
import { safeImage, sanitizeOptions, slugify } from './shop.util';

const staffOf = (u: any): Staff => ({ email: u.email, role: u.role, permissions: u.permissions, restaurantId: u.restaurantId });

class RestaurantDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsOptional() @IsString() @MaxLength(80) slug?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) image?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) cuisines?: string[];
  @IsOptional() @IsBoolean() isVeg?: boolean;
  @IsOptional() @IsString() @MaxLength(250) address?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsNumber() lat?: number | null;
  @IsOptional() @IsNumber() lng?: number | null;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsObject() openingHours?: Record<string, unknown>;
  @IsOptional() @IsInt() @Min(5) @Max(180) prepMinutes?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) costForTwo?: number;
  @IsOptional() @IsInt() @Min(0) @Max(10000000) minOrder?: number;
  @IsOptional() @IsNumber() @Min(0.5) @Max(50) deliveryRadiusKm?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsBoolean() acceptingOrders?: boolean;
}
class CategoryDto { @IsString() @MinLength(1) @MaxLength(60) name: string; @IsOptional() @IsInt() @Min(0) @Max(10000) sort?: number; }
class ItemDto {
  @IsString() @MinLength(1) @MaxLength(100) name: string;
  @IsString() categoryId: string;
  @IsOptional() @IsString() @MaxLength(400) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) image?: string;
  @IsInt() @Min(0) @Max(10000000) price: number;
  @IsOptional() @IsBoolean() isVeg?: boolean;
  @IsOptional() @IsBoolean() available?: boolean;
  @IsOptional() @IsBoolean() bestseller?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(10000) sort?: number;
  @IsOptional() @IsArray() options?: unknown[];
}
class CuisineDto { @IsString() @MinLength(1) @MaxLength(40) name: string; @IsOptional() @IsString() @MaxLength(1000) image?: string; @IsOptional() @IsInt() @Min(0) @Max(1000) sort?: number; }
class StatusDto { @IsString() status: string; @IsOptional() @IsString() @MaxLength(300) reason?: string; @IsOptional() @IsInt() etaMinutes?: number; }

/** What restaurant staff may change on their own restaurant. Everything else needs the Restaurants tab. */
const STAFF_FIELDS = ['acceptingOrders', 'prepMinutes', 'openingHours', 'phone'];

@Controller('shop-admin')
@Feature('shop')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('orders', 'menu', 'restaurants', 'customers')
export class ShopAdminController {
  constructor(private prisma: PrismaService, private orders: OrdersService) {}

  /** 404 (not 403) for another restaurant's data, so staff cannot even tell it exists. */
  private async restaurantFor(u: any, id: string) {
    if (u.role === 'restaurant' && u.restaurantId !== id) throw new NotFoundException('Restaurant not found');
    const r = await this.prisma.restaurant.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Restaurant not found');
    return r;
  }

  /* ------------------------------- restaurants ------------------------------- */
  @Get('restaurants') @Perm('orders', 'menu', 'restaurants')
  async restaurants(@CurrentUser() u: any) {
    const rows = await this.prisma.restaurant.findMany({ where: u.role === 'restaurant' ? { id: u.restaurantId ?? '-' } : {}, orderBy: { name: 'asc' }, include: { _count: { select: { items: true, orders: true } } } });
    return rows.map((r) => ({ ...r, cuisines: parseJson<string[]>(r.cuisines, []), openingHours: parseJson(r.openingHours, {}) }));
  }
  @Get('restaurants/:id') @Perm('orders', 'menu', 'restaurants')
  async restaurant(@CurrentUser() u: any, @Param('id') id: string) {
    const r = await this.restaurantFor(u, id);
    return { ...r, cuisines: parseJson<string[]>(r.cuisines, []), openingHours: parseJson(r.openingHours, {}) };
  }

  private cleanRestaurant(b: Partial<RestaurantDto>) {
    const data: any = {};
    const set = (k: string, v: unknown) => { if (v !== undefined) data[k] = v; };
    for (const k of ['name', 'description', 'address', 'city', 'phone', 'isVeg', 'prepMinutes', 'costForTwo', 'minOrder', 'deliveryRadiusKm', 'active', 'acceptingOrders'] as const) set(k, (b as any)[k]);
    if (b.image !== undefined) data.image = b.image ? safeImage(b.image) ?? (() => { throw new BadRequestException('The image must be a web address or an uploaded image'); })() : null;
    if (b.cuisines) data.cuisines = JSON.stringify(Array.from(new Set(b.cuisines.map((c) => String(c).trim().slice(0, 40)).filter(Boolean))));
    if (b.lat !== undefined || b.lng !== undefined) {
      if (b.lat === null && b.lng === null) { data.lat = null; data.lng = null; }
      else if (!validLatLng(b.lat, b.lng)) throw new BadRequestException('The location is not valid');
      else { data.lat = b.lat; data.lng = b.lng; }
    }
    if (b.openingHours !== undefined) {
      const h = sanitizeHours(b.openingHours);
      if (h.errors.length) throw new BadRequestException(h.errors);
      data.openingHours = JSON.stringify(h.value);
    }
    return data;
  }

  @Post('restaurants') @Perm('restaurants')
  async createRestaurant(@Body() b: RestaurantDto) {
    const base = slugify(b.slug || b.name) || 'restaurant';
    let slug = base;
    for (let i = 2; await this.prisma.restaurant.findUnique({ where: { slug } }); i++) slug = `${base}-${i}`;
    const data = this.cleanRestaurant(b);
    const r = await this.prisma.restaurant.create({ data: { openingHours: JSON.stringify(ALWAYS_OPEN), ...data, slug } });
    return { ...r, cuisines: parseJson(r.cuisines, []), openingHours: parseJson(r.openingHours, {}) };
  }

  @Patch('restaurants/:id') @Perm('orders', 'menu', 'restaurants')
  async updateRestaurant(@CurrentUser() u: any, @Param('id') id: string, @Body() b: Partial<RestaurantDto>) {
    await this.restaurantFor(u, id);
    const staffOnly = u.role === 'restaurant';
    if (staffOnly) { // restaurant staff may only touch the day-to-day fields
      const extra = Object.keys(b).filter((k) => !STAFF_FIELDS.includes(k) && (b as any)[k] !== undefined);
      if (extra.length) throw new ForbiddenException(`Ask KK Shop to change: ${extra.join(', ')}`);
    } else if (!u.permissions.includes('restaurants')) throw new ForbiddenException('You need the Restaurants tab to change this');
    const data = this.cleanRestaurant(b);
    if (b.slug && !staffOnly) {
      const slug = slugify(b.slug);
      if (!slug || (await this.prisma.restaurant.findFirst({ where: { slug, id: { not: id } } }))) throw new BadRequestException('That web address name is already used');
      data.slug = slug;
    }
    const r = await this.prisma.restaurant.update({ where: { id }, data });
    return { ...r, cuisines: parseJson(r.cuisines, []), openingHours: parseJson(r.openingHours, {}) };
  }

  /** A restaurant with orders can never be deleted (the orders must stay readable). Hide it instead. */
  @Delete('restaurants/:id') @Perm('restaurants')
  async removeRestaurant(@Param('id') id: string) {
    if (await this.prisma.order.count({ where: { restaurantId: id } })) throw new BadRequestException('This restaurant has orders, so it cannot be deleted. Switch "Listed on the site" off instead.');
    await this.prisma.restaurant.deleteMany({ where: { id } });
    return { ok: true };
  }

  /* ----------------------------------- menu ----------------------------------- */
  @Get('restaurants/:id/menu') @Perm('menu', 'restaurants')
  async menu(@CurrentUser() u: any, @Param('id') id: string) {
    await this.restaurantFor(u, id);
    const cats = await this.prisma.menuCategory.findMany({ where: { restaurantId: id }, orderBy: { sort: 'asc' }, include: { items: { orderBy: { sort: 'asc' } } } });
    return cats.map((c) => ({ ...c, items: c.items.map((i) => ({ ...i, options: parseJson(i.options, []) })) }));
  }
  @Post('restaurants/:id/categories') @Perm('menu')
  async addCategory(@CurrentUser() u: any, @Param('id') id: string, @Body() b: CategoryDto) {
    await this.restaurantFor(u, id);
    const last = await this.prisma.menuCategory.findFirst({ where: { restaurantId: id }, orderBy: { sort: 'desc' } });
    return this.prisma.menuCategory.create({ data: { restaurantId: id, name: b.name.trim(), sort: b.sort ?? (last?.sort ?? -1) + 1 } });
  }
  @Patch('restaurants/:id/categories/:cid') @Perm('menu')
  async editCategory(@CurrentUser() u: any, @Param('id') id: string, @Param('cid') cid: string, @Body() b: Partial<CategoryDto>) {
    await this.restaurantFor(u, id);
    const r = await this.prisma.menuCategory.updateMany({ where: { id: cid, restaurantId: id }, data: { name: b.name?.trim(), sort: b.sort } });
    if (!r.count) throw new NotFoundException('Category not found');
    return this.prisma.menuCategory.findUnique({ where: { id: cid } });
  }
  @Delete('restaurants/:id/categories/:cid') @Perm('menu')
  async removeCategory(@CurrentUser() u: any, @Param('id') id: string, @Param('cid') cid: string) {
    await this.restaurantFor(u, id);
    await this.prisma.menuCategory.deleteMany({ where: { id: cid, restaurantId: id } }); // its dishes go with it; placed orders keep their own copy
    return { ok: true };
  }

  private cleanItem(b: Partial<ItemDto>) {
    const data: any = {};
    for (const k of ['name', 'description', 'price', 'isVeg', 'available', 'bestseller', 'sort', 'categoryId'] as const) if ((b as any)[k] !== undefined) data[k] = typeof (b as any)[k] === 'string' ? (b as any)[k].trim() : (b as any)[k];
    if (b.image !== undefined) data.image = b.image ? safeImage(b.image) ?? (() => { throw new BadRequestException('The image must be a web address or an uploaded image'); })() : null;
    if (b.options !== undefined) {
      const o = sanitizeOptions(b.options);
      if (o.errors.length) throw new BadRequestException(o.errors);
      data.options = JSON.stringify(o.value);
    }
    return data;
  }
  @Post('restaurants/:id/items') @Perm('menu')
  async addItem(@CurrentUser() u: any, @Param('id') id: string, @Body() b: ItemDto) {
    await this.restaurantFor(u, id);
    if (!(await this.prisma.menuCategory.findFirst({ where: { id: b.categoryId, restaurantId: id } }))) throw new BadRequestException('Choose a category from this restaurant');
    const i = await this.prisma.menuItem.create({ data: { ...this.cleanItem(b), restaurantId: id } });
    return { ...i, options: parseJson(i.options, []) };
  }
  @Patch('restaurants/:id/items/:iid') @Perm('menu')
  async editItem(@CurrentUser() u: any, @Param('id') id: string, @Param('iid') iid: string, @Body() b: Partial<ItemDto>) {
    await this.restaurantFor(u, id);
    if (b.categoryId && !(await this.prisma.menuCategory.findFirst({ where: { id: b.categoryId, restaurantId: id } }))) throw new BadRequestException('Choose a category from this restaurant');
    const r = await this.prisma.menuItem.updateMany({ where: { id: iid, restaurantId: id }, data: this.cleanItem(b) });
    if (!r.count) throw new NotFoundException('Dish not found');
    const i = await this.prisma.menuItem.findUniqueOrThrow({ where: { id: iid } });
    return { ...i, options: parseJson(i.options, []) };
  }
  @Delete('restaurants/:id/items/:iid') @Perm('menu')
  async removeItem(@CurrentUser() u: any, @Param('id') id: string, @Param('iid') iid: string) {
    await this.restaurantFor(u, id);
    await this.prisma.menuItem.deleteMany({ where: { id: iid, restaurantId: id } });
    return { ok: true };
  }

  /* ---------------------------------- cuisines ---------------------------------- */
  @Get('cuisines') @Perm('restaurants') cuisines() { return this.prisma.cuisine.findMany({ orderBy: [{ sort: 'asc' }, { name: 'asc' }] }); }
  @Post('cuisines') @Perm('restaurants')
  async addCuisine(@Body() b: CuisineDto) {
    const name = b.name.trim();
    if (await this.prisma.cuisine.findUnique({ where: { name } })) throw new BadRequestException('That cuisine already exists');
    return this.prisma.cuisine.create({ data: { name, image: b.image ? safeImage(b.image) : null, sort: b.sort ?? 0 } });
  }
  @Patch('cuisines/:id') @Perm('restaurants')
  async editCuisine(@Param('id') id: string, @Body() b: Partial<CuisineDto>) {
    return this.prisma.cuisine.update({ where: { id }, data: { name: b.name?.trim(), image: b.image === undefined ? undefined : b.image ? safeImage(b.image) : null, sort: b.sort } });
  }
  @Delete('cuisines/:id') @Perm('restaurants') async removeCuisine(@Param('id') id: string) { await this.prisma.cuisine.deleteMany({ where: { id } }); return { ok: true }; }

  /* ----------------------------------- orders ----------------------------------- */
  @Get('orders') @Perm('orders')
  list(@CurrentUser() u: any, @Query() q: Record<string, string>) {
    return this.orders.listForStaff(staffOf(u), { status: q.status, restaurantId: q.restaurantId, search: q.search, since: q.since, page: Number(q.page) || 1, pageSize: Number(q.pageSize) || 30 });
  }
  @Get('orders/:id') @Perm('orders') one(@CurrentUser() u: any, @Param('id') id: string) { return this.orders.getForStaff(staffOf(u), id); }
  @Post('orders/:id/status') @Perm('orders') @HttpCode(200)
  status(@CurrentUser() u: any, @Param('id') id: string, @Body() b: StatusDto) { return this.orders.changeStatus(staffOf(u), id, b.status, b.reason, b.etaMinutes); }
  @Get('stats') @Perm('orders') stats(@CurrentUser() u: any) { return this.orders.stats(staffOf(u)); }

  /* --------------------------------- customers --------------------------------- */
  @Get('customers') @Perm('customers')
  async customers(@Query('search') search = '', @Query('page') page = '1') {
    const where: any = search.trim() ? { OR: [{ phone: { contains: search.trim() } }, { name: { contains: search.trim() } }] } : {};
    const [total, rows] = await Promise.all([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (Math.max(Number(page) || 1, 1) - 1) * 30, take: 30, include: { _count: { select: { orders: true } } } }),
    ]);
    return { total, items: rows.map((c) => ({ id: c.id, phone: c.phone, name: c.name, email: c.email, createdAt: c.createdAt, lastLoginAt: c.lastLoginAt, orders: c._count.orders })) };
  }
}
