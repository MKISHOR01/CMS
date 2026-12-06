import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { effectivePermissions } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: process.env.JWT_ACCESS_SECRET!,
    });
  }
  async validate(p: { sub: string; tv?: number; purpose?: string }) {
    if (p.purpose) throw new UnauthorizedException(); // 2FA challenge tokens are not access tokens
    if ((p as any).typ) throw new UnauthorizedException(); // customer tokens are not staff tokens
    const u = await this.prisma.user.findUnique({ where: { id: p.sub } });
    if (!u || !u.active || u.tokenVersion !== p.tv) throw new UnauthorizedException(); // tokenVersion bump = sign out everywhere
    return { id: u.id, email: u.email, role: u.role, permissions: effectivePermissions(u.role, u.permissions), restaurantId: u.restaurantId };
  }
}
