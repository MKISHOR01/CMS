import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Post, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { CurrentUser, JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { Limiter } from '../common/limiter';
import { PrismaService } from '../prisma/prisma.service';
import { Feature } from '../features/feature.guard';
import { PushService, isExpoToken } from './push.service';

class RegisterDto {
  @IsString() @MaxLength(100) token: string;
  @IsOptional() @IsIn(['ios', 'android', 'web', 'unknown']) platform?: string;
  @IsOptional() @IsString() @Matches(/^[a-z]{2,3}$/) lang?: string;
}
class SendDto {
  @IsString() @MinLength(1) @MaxLength(100) title: string;
  @IsString() @MinLength(1) @MaxLength(500) body: string;
  @IsOptional() @IsString() @Matches(/^[a-z0-9-]{1,60}$/) screenKey?: string;
  @IsOptional() @IsString() @Matches(/^[a-z]{2,3}$/) lang?: string;
}

@Feature('push')
@Controller()
export class PushController {
  private registerLimit = new Limiter(20, 60_000);
  private sendLimit = new Limiter(5, 60_000); // a mistaken double-click must not message everyone twice
  constructor(private push: PushService, private prisma: PrismaService) {}

  /** Called by the mobile app on start. */
  @Post('public/push/register') @HttpCode(200)
  async register(@Body() b: RegisterDto, @Req() req: any) {
    if (!this.registerLimit.allowed(req.ip)) return { ok: false };
    this.registerLimit.hit(req.ip);
    if (!isExpoToken(b.token)) throw new BadRequestException('Not an Expo push token');
    await this.push.register(b.token, b.platform ?? 'unknown', b.lang);
    return { ok: true };
  }
  @Delete('public/push/register') @HttpCode(200)
  async unregister(@Body() b: { token?: string }) { if (b?.token) await this.push.unregister(b.token); return { ok: true }; }

  @Get('push') @UseGuards(JwtAuthGuard, RolesGuard) @Perm('push') stats() { return this.push.stats(); }

  @Post('push/send') @HttpCode(200) @UseGuards(JwtAuthGuard, RolesGuard) @Perm('push')
  async send(@Body() b: SendDto, @CurrentUser() u: any) {
    if (!this.sendLimit.allowed(u.id)) throw new BadRequestException('Please wait a minute before sending another notification');
    this.sendLimit.hit(u.id);
    if (b.screenKey) {
      const s = await this.prisma.screen.findUnique({ where: { key: b.screenKey } });
      if (!s || s.publishedVersion == null) throw new BadRequestException('That screen is not published');
    }
    return this.push.send(b, u.email);
  }
}
