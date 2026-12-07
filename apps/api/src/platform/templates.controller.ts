import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsOptional } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import { TemplatesService } from './templates.service';
class ApplyDto { @IsOptional() @IsBoolean() makeHome?: boolean }
/** Starter templates. Super admin only: applying one turns on modules and creates collections and pages. */
@Controller('templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class TemplatesController {
  constructor(private svc: TemplatesService) {}
  @Get() list() { return this.svc.list(); }
  @Post(':key/apply') apply(@Param('key') key: string, @Body() b: ApplyDto) { return this.svc.apply(key, b); }
}
