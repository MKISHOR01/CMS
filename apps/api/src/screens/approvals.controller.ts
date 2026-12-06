import { Body, Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { ApprovalsService } from './approvals.service';
import { Feature } from '../features/feature.guard';

class NoteDto { @IsOptional() @IsString() @MaxLength(500) note?: string; }

@Controller('approvals')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('approvals')
@Feature('approvals')
export class ApprovalsController {
  constructor(private approvals: ApprovalsService) {}
  @Get() list(@Query('status') status?: string) { return this.approvals.list(status); }
  @Get(':id') get(@Param('id') id: string) { return this.approvals.get(id); }
  @Post(':id/approve') @HttpCode(200) approve(@Param('id') id: string, @Body() b: NoteDto, @CurrentUser() u: any) { return this.approvals.approve(id, u.email, b.note); }
  @Post(':id/reject') @HttpCode(200) reject(@Param('id') id: string, @Body() b: NoteDto, @CurrentUser() u: any) { return this.approvals.reject(id, u.email, b.note); }
}
