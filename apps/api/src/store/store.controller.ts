import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { STORE_ORDER_STATUSES, StoreOrderStatus } from '@cms/shared';
import { CurrentCustomer, CustomerGuard } from '../accounts/customer-auth.service';
import { CurrentUser, JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { Feature } from '../features/feature.guard';
import { StoreService, cleanCart } from './store.service';
const num = (v?: string) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

@Feature('store')
@Controller('store')
export class StorePublicController {
  constructor(private svc: StoreService) {}
  @Get('config') config() { return this.svc.publicConfig(); }
  @Get('categories') categories() { return this.svc.categories(); }
  @Get('products') list(@Query() q: Record<string, string>) { return this.svc.list({ q: q.q, category: q.category, sort: q.sort, page: num(q.page), pageSize: num(q.pageSize) }); }
  @Get('products/:slug') one(@Param('slug') slug: string) { return this.svc.detail(slug); }
}

class QuoteDto { @IsArray() lines: unknown[]; }
class PlaceDto { @IsArray() lines: unknown[]; @IsString() addressId: string; @IsString() paymentMethod: string; @IsOptional() @IsString() @MaxLength(300) note?: string; }
@Feature('store')
@Controller('store')
@UseGuards(CustomerGuard)
export class StoreCustomerController {
  constructor(private svc: StoreService) {}
  @Post('quote') @HttpCode(200) quote(@Body() b: QuoteDto) { return this.svc.quote(cleanCart(b.lines)); }
  @Post('orders') place(@CurrentCustomer() c: any, @Body() b: PlaceDto) { return this.svc.place(c.id, { lines: cleanCart(b.lines), addressId: b.addressId, paymentMethod: b.paymentMethod, note: b.note }); }
  @Get('orders') mine(@CurrentCustomer() c: any) { return this.svc.mine(c.id); }
  @Get('orders/:id') one(@CurrentCustomer() c: any, @Param('id') id: string) { return this.svc.getMine(c.id, id); }
  @Post('orders/:id/cancel') @HttpCode(200) cancel(@CurrentCustomer() c: any, @Param('id') id: string) { return this.svc.cancelMine(c.id, id); }
}

class ProductDto {
  @IsOptional() @IsString() @MaxLength(160) name?: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) image?: string;
  @IsOptional() @IsArray() images?: string[];
  @IsOptional() @IsString() @MaxLength(60) sku?: string;
  @IsOptional() price?: number; @IsOptional() comparePrice?: number | null; @IsOptional() stock?: number | null; @IsOptional() @IsInt() sort?: number;
  @IsOptional() @IsBoolean() active?: boolean; @IsOptional() @IsBoolean() featured?: boolean;
  @IsOptional() categoryId?: string | null;
  @IsOptional() @IsArray() options?: unknown[];
}
class CategoryDto { @IsOptional() @IsString() @MaxLength(80) name?: string; @IsOptional() @IsInt() sort?: number; }
class StatusDto {
  @IsIn([...STORE_ORDER_STATUSES]) status: StoreOrderStatus;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsString() @MaxLength(60) carrier?: string;
  @IsOptional() @IsString() @MaxLength(80) trackingCode?: string;
}
@Feature('store')
@Controller('store-admin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StoreAdminController {
  constructor(private svc: StoreService) {}
  @Get('categories') @Perm('products') categories() { return this.svc.adminCategories(); }
  @Post('categories') @Perm('products') addCategory(@Body() b: CategoryDto) { return this.svc.createCategory(b.name ?? ''); }
  @Patch('categories/:id') @Perm('products') editCategory(@Param('id') id: string, @Body() b: CategoryDto) { return this.svc.updateCategory(id, b); }
  @Delete('categories/:id') @Perm('products') removeCategory(@Param('id') id: string) { return this.svc.deleteCategory(id); }
  @Get('products') @Perm('products') products(@Query() q: Record<string, string>) { return this.svc.adminProducts({ q: q.q, page: num(q.page), pageSize: num(q.pageSize) }); }
  @Post('products') @Perm('products') addProduct(@Body() b: ProductDto) { return this.svc.createProduct(b); }
  @Patch('products/:id') @Perm('products') editProduct(@Param('id') id: string, @Body() b: ProductDto) { return this.svc.updateProduct(id, b); }
  @Delete('products/:id') @Perm('products') removeProduct(@Param('id') id: string) { return this.svc.deleteProduct(id); }
  @Get('orders') @Perm('storeOrders') orders(@Query() q: Record<string, string>) { return this.svc.listOrders({ status: q.status, q: q.q, page: num(q.page), pageSize: num(q.pageSize) }); }
  @Post('orders/:id/status') @Perm('storeOrders') @HttpCode(200) status(@Param('id') id: string, @Body() b: StatusDto, @CurrentUser() u: any) { return this.svc.changeStatus(id, b.status, u.email, b); }
}
