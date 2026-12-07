import { BadRequestException, Injectable } from '@nestjs/common';
import { IsBoolean, IsNumber, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { AddressDto, normalizePhone, validLatLng } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
/** Request body for a saved address. Shared by every module that delivers or ships something. */
export class AddressInput {
  @IsString() @MinLength(1) @MaxLength(30) label: string;
  @IsString() @MinLength(3) @MaxLength(200) line1: string;
  @IsOptional() @IsString() @MaxLength(200) line2?: string;
  @IsOptional() @IsString() @MaxLength(120) landmark?: string;
  @IsString() @MinLength(2) @MaxLength(60) city: string;
  @IsString() @Matches(/^\d{6}$/, { message: 'Pincode must be 6 digits' }) pincode: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}
export const addressDto = (a: any): AddressDto => ({
  id: a.id, label: a.label, line1: a.line1, line2: a.line2, landmark: a.landmark, city: a.city, pincode: a.pincode, lat: a.lat, lng: a.lng, phone: a.phone, isDefault: a.isDefault,
});
const MAX_ADDRESSES = 10;
@Injectable()
export class AddressesService {
  constructor(private prisma: PrismaService) {}
  async list(customerId: string) { return (await this.prisma.address.findMany({ where: { customerId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] })).map(addressDto); }
  private clean(b: AddressInput) {
    if ((b.lat !== undefined || b.lng !== undefined) && !validLatLng(b.lat, b.lng)) throw new BadRequestException('The location is not valid');
    const phone = b.phone ? normalizePhone(b.phone) : null;
    if (b.phone && !phone) throw new BadRequestException('Enter a valid 10 digit mobile number for this address');
    return { label: b.label.trim(), line1: b.line1.trim(), line2: b.line2?.trim() || null, landmark: b.landmark?.trim() || null, city: b.city.trim(), pincode: b.pincode, lat: b.lat ?? null, lng: b.lng ?? null, phone };
  }
  async add(customerId: string, b: AddressInput) {
    const count = await this.prisma.address.count({ where: { customerId } });
    if (count >= MAX_ADDRESSES) throw new BadRequestException(`You can save up to ${MAX_ADDRESSES} addresses`);
    const makeDefault = !!b.isDefault || count === 0;
    if (makeDefault) await this.prisma.address.updateMany({ where: { customerId }, data: { isDefault: false } });
    return addressDto(await this.prisma.address.create({ data: { ...this.clean(b), customerId, isDefault: makeDefault } }));
  }
  async edit(customerId: string, id: string, b: AddressInput) {
    if (!(await this.prisma.address.findFirst({ where: { id, customerId } }))) throw new BadRequestException('Address not found');
    if (b.isDefault) await this.prisma.address.updateMany({ where: { customerId }, data: { isDefault: false } });
    return addressDto(await this.prisma.address.update({ where: { id }, data: { ...this.clean(b), ...(b.isDefault ? { isDefault: true } : {}) } }));
  }
  async remove(customerId: string, id: string) {
    await this.prisma.address.deleteMany({ where: { id, customerId } }); // placed orders keep their own copy of the address
    return { ok: true };
  }
}
