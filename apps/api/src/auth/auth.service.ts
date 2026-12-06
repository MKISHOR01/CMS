import { BadRequestException, HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';
import { effectivePermissions } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { LogsService } from '../logs/logs.service';
import { MailService } from '../mail/mail.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { Limiter } from '../common/limiter';
import { decrypt, encrypt, randomToken, sha256 } from '../common/crypto';

const ACCESS_TTL = '15m';
const REFRESH_DAYS = 7;
authenticator.options = { window: 1 }; // accept the previous/next 30s code for clock drift

@Injectable()
export class AuthService {
  // 5 failed passwords per account+IP, 30 per IP, per 15 minutes
  private failsAccount = new Limiter(5, 15 * 60_000);
  private failsIp = new Limiter(30, 15 * 60_000);
  private twoFa = new Limiter(5, 15 * 60_000);
  private forgot = new Limiter(3, 60 * 60_000);

  constructor(private prisma: PrismaService, private jwt: JwtService, private logs: LogsService, private mail: MailService, private integrations: IntegrationsService) {}

  private tooMany(mins: number): never {
    throw new HttpException(`Too many failed attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`, HttpStatus.TOO_MANY_REQUESTS);
  }

  /** Issues an access token and a rotating refresh token backed by a database session. */
  private async issue(u: { id: string; email: string; role: string; tokenVersion: number }) {
    const session = await this.prisma.refreshSession.create({ data: { userId: u.id, expiresAt: new Date(Date.now() + REFRESH_DAYS * 86400_000) } });
    const base = { sub: u.id, tv: u.tokenVersion };
    return {
      accessToken: this.jwt.sign({ ...base, email: u.email, role: u.role }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: ACCESS_TTL }),
      refreshToken: this.jwt.sign({ ...base, jti: session.id }, { secret: process.env.JWT_REFRESH_SECRET, expiresIn: `${REFRESH_DAYS}d` }),
    };
  }
  private publicUser(u: any) {
    return { id: u.id, email: u.email, name: u.name, role: u.role, permissions: effectivePermissions(u.role, u.permissions), totpEnabled: !!u.totpEnabled };
  }
  private async revokeAll(userId: string, bumpVersion: boolean) {
    await this.prisma.refreshSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    if (bumpVersion) await this.prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
  }

  /* ---------------- login ---------------- */
  async login(email: string, password: string, ip: string) {
    const acct = `${ip}|${email.toLowerCase()}`;
    if (!this.failsAccount.allowed(acct)) this.tooMany(this.failsAccount.retryAfterMinutes(acct));
    if (!this.failsIp.allowed(ip)) this.tooMany(this.failsIp.retryAfterMinutes(ip));

    const u = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    // always run a hash comparison so response time does not reveal whether the account exists
    const ok = await bcrypt.compare(password, u?.passwordHash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
    if (!u || !u.active || !ok) {
      this.failsAccount.hit(acct); this.failsIp.hit(ip);
      await this.logs.write({ level: 'warn', type: 'audit', action: 'login.failed', userEmail: email, message: 'Failed login' });
      throw new UnauthorizedException('Invalid credentials');
    }
    this.failsAccount.reset(acct);

    if (u.totpEnabled) {
      const challengeToken = this.jwt.sign({ sub: u.id, purpose: '2fa' }, { secret: process.env.JWT_ACCESS_SECRET, expiresIn: '5m' });
      return { twoFactorRequired: true as const, challengeToken };
    }
    await this.logs.write({ level: 'info', type: 'audit', action: 'login', userEmail: u.email, message: 'Login' });
    return { ...(await this.issue(u)), user: this.publicUser(u) };
  }

  async login2fa(challengeToken: string, code: string) {
    let payload: any;
    try { payload = this.jwt.verify(challengeToken, { secret: process.env.JWT_ACCESS_SECRET }); } catch { throw new UnauthorizedException('Sign in again'); }
    if (payload.purpose !== '2fa') throw new UnauthorizedException('Sign in again');
    if (!this.twoFa.allowed(payload.sub)) this.tooMany(this.twoFa.retryAfterMinutes(payload.sub));
    const u = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!u || !u.active || !u.totpEnabled || !u.totpSecret) throw new UnauthorizedException('Sign in again');

    const clean = code.replace(/\s|-/g, '');
    let ok = /^\d{6}$/.test(clean) && authenticator.check(clean, decrypt(u.totpSecret));
    if (!ok) { // a one-time recovery code
      const hashes: string[] = JSON.parse(u.recoveryCodes ?? '[]');
      const h = sha256(clean.toLowerCase());
      if (hashes.includes(h)) {
        ok = true;
        await this.prisma.user.update({ where: { id: u.id }, data: { recoveryCodes: JSON.stringify(hashes.filter((x) => x !== h)) } });
        await this.logs.write({ level: 'warn', type: 'audit', action: 'login.recovery_code', userEmail: u.email, message: 'Signed in with a recovery code' });
      }
    }
    if (!ok) {
      this.twoFa.hit(u.id);
      await this.logs.write({ level: 'warn', type: 'audit', action: 'login.2fa_failed', userEmail: u.email, message: 'Wrong two-step code' });
      throw new UnauthorizedException('Invalid code');
    }
    this.twoFa.reset(u.id);
    await this.logs.write({ level: 'info', type: 'audit', action: 'login', userEmail: u.email, message: 'Login (two-step)' });
    return { ...(await this.issue(u)), user: this.publicUser(u) };
  }

  /* ---------------- sessions ---------------- */
  async refresh(token: string) {
    let p: any;
    try { p = this.jwt.verify(token, { secret: process.env.JWT_REFRESH_SECRET }); } catch { throw new UnauthorizedException('Invalid refresh token'); }
    const s = p.jti ? await this.prisma.refreshSession.findUnique({ where: { id: p.jti }, include: { user: true } }) : null;
    if (!s || s.expiresAt < new Date()) throw new UnauthorizedException('Invalid refresh token');
    if (s.revokedAt) { // a used/revoked token came back: assume it was stolen, end every session
      await this.revokeAll(s.userId, true);
      await this.logs.write({ level: 'warn', type: 'audit', action: 'session.reuse', userEmail: s.user.email, message: 'Refresh token reuse detected. All sessions revoked.' });
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (!s.user.active || s.user.tokenVersion !== p.tv) throw new UnauthorizedException('Invalid refresh token');
    await this.prisma.refreshSession.update({ where: { id: s.id }, data: { revokedAt: new Date() } });
    return { ...(await this.issue(s.user)), user: this.publicUser(s.user) };
  }

  async logout(token?: string) {
    try {
      const p: any = this.jwt.verify(token ?? '', { secret: process.env.JWT_REFRESH_SECRET });
      if (p.jti) await this.prisma.refreshSession.updateMany({ where: { id: p.jti, revokedAt: null }, data: { revokedAt: new Date() } });
    } catch { /* already invalid: nothing to revoke */ }
    return { ok: true };
  }

  async me(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new UnauthorizedException();
    return this.publicUser(u);
  }

  /* ---------------- password ---------------- */
  async changePassword(id: string, current: string, next: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u || !(await bcrypt.compare(current, u.passwordHash))) throw new BadRequestException('Current password is wrong');
    await this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(next, 10) } });
    await this.revokeAll(id, true); // signs out every other device
    const fresh = (await this.prisma.user.findUnique({ where: { id } }))!;
    await this.logs.write({ level: 'info', type: 'audit', action: 'password.changed', userEmail: u.email, message: 'Password changed' });
    return { ...(await this.issue(fresh)), user: this.publicUser(fresh) };
  }

  /** Always answers the same, so it cannot be used to find out which emails have accounts. */
  async forgotPassword(email: string, ip: string) {
    const key = `${ip}|${email.toLowerCase()}`;
    if (!this.forgot.allowed(key)) return { ok: true };
    this.forgot.hit(key);
    const u = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (u && u.active) {
      await this.prisma.passwordReset.deleteMany({ where: { userId: u.id, usedAt: null } });
      const token = randomToken();
      await this.prisma.passwordReset.create({ data: { userId: u.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600_000) } });
      const base = await this.integrations.url('adminUrl');
      await this.mail.send({
        to: u.email, subject: 'Reset your password',
        text: `Hi ${u.name},\n\nUse this link within 1 hour to choose a new password:\n${base}/reset?token=${token}\n\nIf you did not ask for this, ignore this email.`,
      });
    }
    return { ok: true };
  }

  async resetPassword(token: string, password: string) {
    const r = await this.prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!r || r.usedAt || r.expiresAt < new Date() || !r.user.active) throw new BadRequestException('This reset link is invalid or has expired');
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: r.userId }, data: { passwordHash: await bcrypt.hash(password, 10) } }),
      this.prisma.passwordReset.update({ where: { id: r.id }, data: { usedAt: new Date() } }),
    ]);
    await this.revokeAll(r.userId, true);
    await this.logs.write({ level: 'info', type: 'audit', action: 'password.reset', userEmail: r.user.email, message: 'Password reset by email link' });
    return { ok: true };
  }

  /* ---------------- two-step login (TOTP) ---------------- */
  async setup2fa(id: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new UnauthorizedException();
    if (u.totpEnabled) throw new BadRequestException('Two-step login is already on');
    const secret = authenticator.generateSecret();
    await this.prisma.user.update({ where: { id }, data: { totpSecret: encrypt(secret) } });
    const otpauthUrl = authenticator.keyuri(u.email, process.env.TOTP_ISSUER ?? 'CMS', secret);
    return { secret, otpauthUrl, qr: await QRCode.toDataURL(otpauthUrl) };
  }

  async enable2fa(id: string, code: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u?.totpSecret || u.totpEnabled) throw new BadRequestException('Start the setup first');
    if (!authenticator.check(code.replace(/\s/g, ''), decrypt(u.totpSecret))) throw new BadRequestException('That code is not correct');
    const codes = Array.from({ length: 8 }, () => `${randomToken(3)}-${randomToken(3)}`);
    await this.prisma.user.update({ where: { id }, data: { totpEnabled: true, recoveryCodes: JSON.stringify(codes.map((c) => sha256(c.replace(/-/g, '').toLowerCase()))) } });
    await this.logs.write({ level: 'info', type: 'audit', action: '2fa.enabled', userEmail: u.email, message: 'Two-step login enabled' });
    return { recoveryCodes: codes }; // shown once, only hashes are kept
  }

  async disable2fa(id: string, password: string, code: string) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u?.totpEnabled || !u.totpSecret) throw new BadRequestException('Two-step login is not on');
    if (!(await bcrypt.compare(password, u.passwordHash))) throw new BadRequestException('Password is wrong');
    if (!authenticator.check(code.replace(/\s/g, ''), decrypt(u.totpSecret))) throw new BadRequestException('That code is not correct');
    await this.prisma.user.update({ where: { id }, data: { totpEnabled: false, totpSecret: null, recoveryCodes: null } });
    await this.revokeAll(id, true);
    await this.logs.write({ level: 'warn', type: 'audit', action: '2fa.disabled', userEmail: u.email, message: 'Two-step login disabled' });
    return { ok: true };
  }
}
