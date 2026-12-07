import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsBoolean, IsIn, IsISO8601, IsInt, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { BOOKING_STATUSES, BookingStatus } from '@cms/shared';
import { CurrentCustomer, CustomerGuard } from '../accounts/customer-auth.service';
import { CurrentUser, JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { Feature } from '../features/feature.guard';
import { BookingsService } from './bookings.service';
const num = (v?: string) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

@Feature('bookings')
@Controller('bookings')
export class BookingsPublicController {
  constructor(private svc: BookingsService) {}
  @Get('services') services() { return this.svc.publicServices(); }
  @Get('services/:id') service(@Param('id') id: string) { return this.svc.publicService(id); }
  @Get('services/:id/slots') slots(@Param('id') id: string, @Query('date') date: string) { return this.svc.slots(id, date); }
}

class PlaceDto {
  @IsString() @MaxLength(40) serviceId: string;
  @IsISO8601() startsAt: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsOptional() @IsString() @MaxLength(60) name?: string;
}
@Feature('bookings')
@Controller('bookings')
@UseGuards(CustomerGuard)
export class BookingsCustomerController {
  constructor(private svc: BookingsService) {}
  @Post() place(@CurrentCustomer() c: any, @Body() b: PlaceDto) { return this.svc.place(c, b); }
  @Get('mine') mine(@CurrentCustomer() c: any) { return this.svc.mine(c.id); }
  @Post(':id/cancel') @HttpCode(200) cancel(@CurrentCustomer() c: any, @Param('id') id: string) { return this.svc.cancelMine(c.id, id); }
}

class StatusDto { @IsIn([...BOOKING_STATUSES]) status: BookingStatus; @IsOptional() @IsString() @MaxLength(300) reason?: string; }
class ServiceDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(1000) image?: string;
  @IsOptional() @IsInt() durationMin?: number; @IsOptional() @IsInt() price?: number; @IsOptional() @IsInt() capacity?: number; @IsOptional() @IsInt() sort?: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsObject() hours?: Record<string, unknown>;
}
@Feature('bookings')
@Controller('bookings-admin')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BookingsAdminController {
  constructor(private svc: BookingsService) {}
  @Get('services') @Perm('services', 'bookings') services() { return this.svc.listServices(); }
  @Post('services') @Perm('services') createService(@Body() b: ServiceDto) { return this.svc.createService(b); }
  @Patch('services/:id') @Perm('services') updateService(@Param('id') id: string, @Body() b: ServiceDto) { return this.svc.updateService(id, b); }
  @Delete('services/:id') @Perm('services') deleteService(@Param('id') id: string) { return this.svc.deleteService(id); }
  @Get('bookings') @Perm('bookings') list(@Query() q: Record<string, string>) { return this.svc.listAll({ status: q.status, date: q.date, serviceId: q.serviceId, page: num(q.page), pageSize: num(q.pageSize) }); }
  @Post('bookings/:id/status') @Perm('bookings') @HttpCode(200) status(@Param('id') id: string, @Body() b: StatusDto, @CurrentUser() u: any) { return this.svc.changeStatus(id, b.status, u.email, b.reason); }
}
