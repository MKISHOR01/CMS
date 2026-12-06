import { Controller, Delete, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { LogsService } from './logs.service';

@Controller('logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('logs')
export class LogsController {
  constructor(private logs: LogsService) {}
  @Get() list(@Query() q: any) { return this.logs.list(q); }
  @Post('cleanup') cleanup() { return this.logs.cleanup(); }
  @Delete() clear() { return this.logs.clear(); }
}
