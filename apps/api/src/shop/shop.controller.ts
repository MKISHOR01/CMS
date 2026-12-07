import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { CartLineInput, normalizePhone, validLatLng } from '@cms/shared';
import { Feature } from '../features/feature.guard';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogService } from './catalog.service';
import { CurrentCustomer, CustomerAuthService, CustomerGuard } from '../accounts/customer-auth.service';
import { OrdersService } from './orders.service';
import { AddressesService, AddressInput } from '../accounts/addresses.service';
import { addressDto } from './shop.util';

const num = (v: unknown) => (v === undefined || v === '' || v === null ? undefined : Number.isFinite(Number(v)) ? Number(v) : undefined);

/** Accepts only the shape a cart line may have. Everything else the client sends is thrown away. */
export function cleanLines(lines: unknown): CartLineInput[] {
  if (!Array.isArray(lines)) throw new BadRequestException('Your cart is empty');
  if (lines.length > 100) throw new BadRequestException('Too many items');
  return lines.map((l: any) => {
    const choices: Record<string, string[]> = {};
    if (l?.choices && typeof l.choices === 'object' && !Array.isArray(l.choices)) {
      const keys = Object.keys(l.choices).slice(0, 20);
      for (const k of keys) { const v = l.choices[k]; if (Array.isArray(v)) choices[String(k).slice(0, 60)] = v.slice(0, 20).map((x) => String(x).slice(0, 60)); }
    }
    return { itemId: String(l?.itemId ?? '').slice(0, 40), qty: Number(l?.qty), choices };
  });
}

/* ---------------------------------- public ---------------------------------- */
@Controller('shop')
@Feature('shop')
export class ShopPublicController {
  constructor(private catalog: CatalogService) {}

  @Get('config') config() { return this.catalog.publicConfig(); }

  @Get('restaurants')
  list(@Query() q: Record<string, string>) {
    return this.catalog.list({
      q: q.q, cuisine: q.cuisine, veg: q.veg === '1' || q.veg === 'true', minRating: num(q.minRating), sort: q.sort,
      lat: num(q.lat), lng: num(q.lng), page: num(q.page), pageSize: num(q.pageSize),
    });
  }
  @Get('restaurants/:slug') detail(@Param('slug') slug: string, @Query('lat') lat?: string, @Query('lng') lng?: string) { return this.catalog.detail(slug, { lat: num(lat), lng: num(lng) }); }
  @Get('search') search(@Query('q') q = '', @Query('lat') lat?: string, @Query('lng') lng?: string) { return this.catalog.search(q.slice(0, 80), { lat: num(lat), lng: num(lng) }); }
  @Get('cuisines') cuisines() { return this.catalog.cuisines(); }
}

/* ----------------------------------- login ----------------------------------- */
class OtpDto { @IsString() @MaxLength(20) phone: string; }
class VerifyDto { @IsString() @MaxLength(20) phone: string; @IsString() @Matches(/^\d{6}$/) code: string; @IsOptional() @IsString() @MaxLength(60) name?: string; }

@Controller('shop/auth')
@Feature('shop')
export class ShopAuthController {
  constructor(private auth: CustomerAuthService) {}
  @Post('otp') @HttpCode(200) otp(@Body() b: OtpDto, @Req() req: any) { return this.auth.requestOtp(b.phone, req.ip); }
  @Post('verify') @HttpCode(200) verify(@Body() b: VerifyDto, @Req() req: any) { return this.auth.verifyOtp(b.phone, b.code, b.name, req.ip); }
}

/* ------------------------------ customer (signed in) ------------------------------ */
class ProfileDto { @IsOptional() @IsString() @MaxLength(60) name?: string; @IsOptional() @IsEmail() @MaxLength(120) email?: string; }
class LineDto { @IsString() itemId: string; @IsInt() @Min(1) @Max(100) qty: number; @IsOptional() @IsObject() choices?: Record<string, string[]>; }
class QuoteDto {
  @IsString() restaurantId: string;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => LineDto) lines: LineDto[];
  @IsOptional() @IsString() addressId?: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsInt() @Min(0) @Max(100000) tip?: number;
}
class PlaceDto {
  @IsString() restaurantId: string;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => LineDto) lines: LineDto[];
  @IsString() addressId: string;
  @IsString() paymentMethod: string;
  @IsOptional() @IsInt() @Min(0) @Max(100000) tip?: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

@Controller('shop')
@Feature('shop')
@UseGuards(CustomerGuard)
export class ShopCustomerController {
  constructor(private prisma: PrismaService, private orders: OrdersService, private auth: CustomerAuthService, private addrs: AddressesService) {}

  @Get('me') me(@CurrentCustomer() c: any) { return this.auth.publicCustomer(c); }
  @Patch('me') async updateMe(@CurrentCustomer() c: any, @Body() b: ProfileDto) {
    return this.auth.publicCustomer(await this.prisma.customer.update({ where: { id: c.id }, data: { name: b.name?.trim() || undefined, email: b.email?.trim().toLowerCase() || undefined } }));
  }
  @Post('logout-all') @HttpCode(200) async logoutAll(@CurrentCustomer() c: any) { await this.auth.revokeAll(c.id); return { ok: true }; }

  /* addresses (shared with other modules: see accounts/addresses.service.ts) */
  @Get('addresses') addresses(@CurrentCustomer() c: any) { return this.addrs.list(c.id); }
  @Post('addresses') addAddress(@CurrentCustomer() c: any, @Body() b: AddressInput) { return this.addrs.add(c.id, b); }
  @Patch('addresses/:id') editAddress(@CurrentCustomer() c: any, @Param('id') id: string, @Body() b: AddressInput) { return this.addrs.edit(c.id, id, b); }
  @Delete('addresses/:id') removeAddress(@CurrentCustomer() c: any, @Param('id') id: string) { return this.addrs.remove(c.id, id); }
  /* cart and orders */
  @Post('quote') @HttpCode(200)
  async quote(@CurrentCustomer() c: any, @Body() b: QuoteDto) {
    let address: { lat?: number | null; lng?: number | null } | undefined = b.lat !== undefined ? { lat: b.lat, lng: b.lng } : undefined;
    if (b.addressId) address = (await this.prisma.address.findFirst({ where: { id: b.addressId, customerId: c.id } })) ?? undefined;
    const q = await this.orders.quote({ restaurantId: b.restaurantId, lines: cleanLines(b.lines), address, tip: b.tip });
    const { restaurant, ...rest } = q;
    return { ...rest, restaurant: { id: restaurant.id, name: restaurant.name, slug: restaurant.slug } };
  }
  @Post('orders') place(@CurrentCustomer() c: any, @Body() b: PlaceDto) { return this.orders.place(c.id, { ...b, lines: cleanLines(b.lines) }); }
  @Get('orders') list(@CurrentCustomer() c: any) { return this.orders.listMine(c.id); }
  @Get('orders/:id') one(@CurrentCustomer() c: any, @Param('id') id: string) { return this.orders.getMine(c.id, id); }
  @Post('orders/:id/cancel') @HttpCode(200) cancel(@CurrentCustomer() c: any, @Param('id') id: string) { return this.orders.cancelMine(c.id, id); }
}
