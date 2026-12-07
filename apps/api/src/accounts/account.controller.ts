import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { Feature } from '../features/feature.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AddressesService, AddressInput } from './addresses.service';
import { CurrentCustomer, CustomerAuthService, CustomerGuard } from './customer-auth.service';
class OtpDto { @IsString() @MaxLength(20) phone: string; }
class VerifyDto { @IsString() @MaxLength(20) phone: string; @IsString() @Matches(/^\d{6}$/) code: string; @IsOptional() @IsString() @MaxLength(60) name?: string; }
class ProfileDto { @IsOptional() @IsString() @MaxLength(60) name?: string; @IsOptional() @IsEmail() @MaxLength(120) email?: string; }
/** Visitor sign-in for any module. (The shop keeps its older /shop/auth and /shop/me routes, which do the same.) */
@Controller('account')
@Feature('accounts')
export class AccountController {
  constructor(private auth: CustomerAuthService, private prisma: PrismaService, private addrs: AddressesService) {}
  @Post('auth/otp') @HttpCode(200) otp(@Body() b: OtpDto, @Req() req: any) { return this.auth.requestOtp(b.phone, req.ip); }
  @Post('auth/verify') @HttpCode(200) verify(@Body() b: VerifyDto, @Req() req: any) { return this.auth.verifyOtp(b.phone, b.code, b.name, req.ip); }
  @Get('me') @UseGuards(CustomerGuard) me(@CurrentCustomer() c: any) { return this.auth.publicCustomer(c); }
  @Patch('me') @UseGuards(CustomerGuard) async update(@CurrentCustomer() c: any, @Body() b: ProfileDto) {
    return this.auth.publicCustomer(await this.prisma.customer.update({ where: { id: c.id }, data: { ...(b.name !== undefined ? { name: b.name.trim() || null } : {}), ...(b.email !== undefined ? { email: b.email.trim().toLowerCase() || null } : {}) } }));
  }
  @Post('logout-all') @UseGuards(CustomerGuard) @HttpCode(200) async logoutAll(@CurrentCustomer() c: any) { await this.auth.revokeAll(c.id); return { ok: true }; }
  /** Saved delivery/shipping addresses, usable by any module that sends something. */
  @Get('addresses') @UseGuards(CustomerGuard) addresses(@CurrentCustomer() c: any) { return this.addrs.list(c.id); }
  @Post('addresses') @UseGuards(CustomerGuard) addAddress(@CurrentCustomer() c: any, @Body() b: AddressInput) { return this.addrs.add(c.id, b); }
  @Patch('addresses/:id') @UseGuards(CustomerGuard) editAddress(@CurrentCustomer() c: any, @Param('id') id: string, @Body() b: AddressInput) { return this.addrs.edit(c.id, id, b); }
  @Delete('addresses/:id') @UseGuards(CustomerGuard) removeAddress(@CurrentCustomer() c: any, @Param('id') id: string) { return this.addrs.remove(c.id, id); }
}
