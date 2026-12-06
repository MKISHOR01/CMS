import { BadRequestException, Body, Controller, Get, HttpCode, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { Limiter } from '../common/limiter';
import { AnalyticsService } from './analytics.service';
import { Feature } from '../features/feature.guard';

class EventDto {
  @IsIn(['view', 'click']) type: 'view' | 'click';
  @IsIn(['web', 'mobile']) platform: 'web' | 'mobile';
  @IsString() @Matches(/^[a-z0-9-]{1,60}$/) screenKey: string;
  @IsOptional() @IsString() @Matches(/^[a-z0-9]{1,40}$/i) widgetId?: string;
  @IsOptional() @IsString() @MaxLength(80) label?: string;
}

@Controller()
@Feature('analytics')
export class AnalyticsController {
  private limiter = new Limiter(120, 60_000); // events per visitor per minute
  constructor(private analytics: AnalyticsService) {}

  /** Public, fire-and-forget. Always answers 204-style success so clients never retry or break the page. */
  @Post('public/events') @HttpCode(202)
  async event(@Body() b: EventDto, @Req() req: any) {
    if (!this.limiter.allowed(req.ip)) return { ok: false };
    this.limiter.hit(req.ip);
    return { ok: await this.analytics.record(b) };
  }

  @Get('analytics/summary') @UseGuards(JwtAuthGuard, RolesGuard) @Perm('analytics')
  summary(@Query('days') days?: string) {
    const n = Number(days ?? 30);
    if (![7, 30, 90].includes(n)) throw new BadRequestException('days must be 7, 30 or 90');
    return this.analytics.summary(n);
  }
}
