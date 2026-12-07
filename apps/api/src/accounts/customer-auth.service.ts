import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable, ServiceUnavailableException, UnauthorizedException, createParamDecorator } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomInt, timingSafeEqual } from 'crypto';
import { normalizePhone } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { SettingsService } from '../settings/settings.service';
import { Limiter } from '../common/limiter';
import { sha256 } from '../common/crypto';
import { SmsService } from './sms.service';
import { BadRequestException } from '@nestjs/common';

const OTP_TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;
const TOKEN_DAYS = 30;

/** Marks the token as a CUSTOMER token so it can never be used on staff routes (and the reverse). */
export const CUSTOMER_TOKEN_TYPE = 'cust';

@Injectable()
export class CustomerAuthService {
  private phoneLimit = new Limiter(3, 10 * 60_000);    // 3 codes per number per 10 minutes
  private ipLimit = new Limiter(10, 10 * 60_000);       // 10 codes per IP per 10 minutes
  private verifyIpLimit = new Limiter(30, 10 * 60_000);
  constructor(private prisma: PrismaService, private jwt: JwtService, private sms: SmsService, private logs: LogsService, private settings: SettingsService) {}

  private tooMany(): never { throw new HttpException('Too many attempts. Please wait a few minutes and try again.', HttpStatus.TOO_MANY_REQUESTS); }

  /** Always answers the same way, so it cannot be used to find out which numbers have accounts. */
  async requestOtp(rawPhone: string, ip: string) {
    const phone = normalizePhone(rawPhone);
    if (!phone) throw new BadRequestException('Enter a valid 10 digit mobile number');
    if (!this.phoneLimit.allowed(phone) || !this.ipLimit.allowed(ip)) this.tooMany();
    this.phoneLimit.hit(phone); this.ipLimit.hit(ip);

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    // outside development a code that cannot be delivered must not be created: tell the customer plainly
    if (process.env.NODE_ENV === 'production' && !(await this.sms.configured())) throw new ServiceUnavailableException('Login by SMS is not available right now. Please try again later.');
    await this.prisma.otpCode.updateMany({ where: { phone, usedAt: null }, data: { usedAt: new Date() } }); // older codes stop working
    await this.prisma.otpCode.create({ data: { phone, codeHash: sha256(`${phone}:${code}`), expiresAt: new Date(Date.now() + OTP_TTL_MS) } });
    const brand = ((await this.settings.site()).siteName || 'Your').slice(0, 40);
    const sent = await this.sms.send(phone, `${code} is your ${brand} login code. It is valid for 5 minutes. Do not share it with anyone.`);
    if (!sent.ok) throw new ServiceUnavailableException('We could not send the code. Please try again in a moment.');
    return { ok: true, resendInSeconds: 30 };
  }

  async verifyOtp(rawPhone: string, code: string, name: string | undefined, ip: string) {
    const phone = normalizePhone(rawPhone);
    if (!phone || !/^\d{6}$/.test(code)) throw new UnauthorizedException('That code is not right');
    if (!this.verifyIpLimit.allowed(ip)) this.tooMany();
    this.verifyIpLimit.hit(ip);

    const row = await this.prisma.otpCode.findFirst({ where: { phone, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } });
    if (!row || row.attempts >= MAX_ATTEMPTS) throw new UnauthorizedException('That code has expired. Please ask for a new one.');
    const good = Buffer.from(row.codeHash, 'hex'), tried = Buffer.from(sha256(`${phone}:${code}`), 'hex');
    if (good.length !== tried.length || !timingSafeEqual(good, tried)) {
      await this.prisma.otpCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('That code is not right');
    }
    await this.prisma.otpCode.update({ where: { id: row.id }, data: { usedAt: new Date() } });

    const cleanName = name?.trim().slice(0, 60) || undefined;
    const existing = await this.prisma.customer.findUnique({ where: { phone } });
    const customer = existing
      ? await this.prisma.customer.update({ where: { id: existing.id }, data: { lastLoginAt: new Date(), ...(cleanName && !existing.name ? { name: cleanName } : {}) } })
      : await this.prisma.customer.create({ data: { phone, name: cleanName ?? null, lastLoginAt: new Date() } });
    await this.logs.write({ level: 'info', type: 'audit', action: 'customer.login', userEmail: phone, message: existing ? 'Customer login' : 'New customer' });
    return { token: this.sign(customer), customer: this.publicCustomer(customer), isNew: !existing };
  }

  sign(c: { id: string; tokenVersion: number }) {
    return this.jwt.sign({ sub: c.id, typ: CUSTOMER_TOKEN_TYPE, tv: c.tokenVersion }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: `${TOKEN_DAYS}d` });
  }
  publicCustomer(c: { id: string; phone: string; name: string | null; email: string | null }) { return { id: c.id, phone: c.phone, name: c.name, email: c.email }; }

  /** "Log out everywhere": every token issued so far stops working. */
  async revokeAll(id: string) { await this.prisma.customer.update({ where: { id }, data: { tokenVersion: { increment: 1 } } }); }
}

@Injectable()
export class CustomerGuard implements CanActivate {
  constructor(private jwt: JwtService, private prisma: PrismaService) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    const raw = String(req.headers.authorization ?? '');
    if (!raw.startsWith('Bearer ')) throw new UnauthorizedException();
    let p: any;
    try { p = this.jwt.verify(raw.slice(7), { secret: process.env.JWT_ACCESS_SECRET }); } catch { throw new UnauthorizedException(); }
    if (p.typ !== CUSTOMER_TOKEN_TYPE) throw new UnauthorizedException(); // staff tokens are not customer tokens
    const c = await this.prisma.customer.findUnique({ where: { id: p.sub } });
    if (!c || c.tokenVersion !== p.tv) throw new UnauthorizedException();
    req.customer = c;
    return true;
  }
}

export const CurrentCustomer = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().customer);
