import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { ROLES, defaultPermissions, effectivePermissions, sanitizePermissions } from '@cms/shared';
import { CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import { PrismaService } from '../prisma/prisma.service';

class CreateUserDto {
  @IsEmail() email: string; @IsString() name: string; @IsString() @MinLength(8) password: string;
  @IsIn(ROLES as unknown as string[]) role: string;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  /** required for the "restaurant" role */
  @IsOptional() @IsString() restaurantId?: string;
}
class UpdateUserDto {
  @IsOptional() @IsString() name?: string; @IsOptional() @IsString() @MinLength(8) password?: string;
  @IsOptional() @IsIn(ROLES as unknown as string[]) role?: string; @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @IsOptional() @IsString() restaurantId?: string | null;
}
/** Restaurant staff may only ever hold these tabs, whatever is sent. */
const RESTAURANT_TABS = ['orders', 'menu'];
const forRole = (role: string, perms: string[]) => (role === 'restaurant' ? sanitizePermissions(perms).filter((p) => RESTAURANT_TABS.includes(p)) : sanitizePermissions(perms));
const pub = (u: any) => ({ restaurantId: u.restaurantId ?? null, id: u.id, email: u.email, name: u.name, role: u.role, active: u.active, createdAt: u.createdAt, permissions: effectivePermissions(u.role, u.permissions) });

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class UsersController {
  constructor(private prisma: PrismaService) {}

  private async checkRestaurant(role: string, restaurantId?: string | null) {
    if (role !== 'restaurant') return null; // only restaurant staff are linked to a restaurant
    if (!restaurantId || !(await this.prisma.restaurant.findUnique({ where: { id: restaurantId } }))) throw new BadRequestException('Choose the restaurant this account belongs to');
    return restaurantId;
  }

  @Get() async list() { return (await this.prisma.user.findMany({ orderBy: { createdAt: 'asc' } })).map(pub); }

  @Post() async create(@Body() b: CreateUserDto) {
    const exists = await this.prisma.user.findUnique({ where: { email: b.email.toLowerCase() } });
    if (exists) throw new BadRequestException('Email already in use');
    return pub(await this.prisma.user.create({
      data: { email: b.email.toLowerCase(), name: b.name, role: b.role, restaurantId: await this.checkRestaurant(b.role, b.restaurantId), permissions: JSON.stringify(b.permissions ? forRole(b.role, b.permissions) : defaultPermissions(b.role)), passwordHash: await bcrypt.hash(b.password, 10) },
    }));
  }

  @Patch(':id') async update(@Param('id') id: string, @Body() b: UpdateUserDto, @CurrentUser() me: any) {
    if (id === me.id && (b.active === false || (b.role && b.role !== 'super_admin')))
      throw new BadRequestException('You cannot demote or deactivate yourself');
    const current = await this.prisma.user.findUnique({ where: { id } });
    if (!current) throw new BadRequestException('User not found');
    const role = b.role ?? current.role;
    const data: any = { name: b.name, role: b.role, active: b.active };
    if (b.role || b.restaurantId !== undefined) data.restaurantId = await this.checkRestaurant(role, b.restaurantId !== undefined ? b.restaurantId : current.restaurantId);
    if (b.permissions) data.permissions = JSON.stringify(forRole(role, b.permissions));
    else if (b.role === 'restaurant') data.permissions = JSON.stringify(defaultPermissions('restaurant'));
    if (b.password) { data.passwordHash = await bcrypt.hash(b.password, 10); data.tokenVersion = { increment: 1 }; }
    if (b.role || b.active === false) data.tokenVersion = { increment: 1 }; // role/active changes take effect at once
    return pub(await this.prisma.user.update({ where: { id }, data }));
  }

  @Delete(':id') async remove(@Param('id') id: string, @CurrentUser() me: any) {
    if (id === me.id) throw new BadRequestException('You cannot delete yourself');
    await this.prisma.user.delete({ where: { id } });
    return { ok: true };
  }
}
