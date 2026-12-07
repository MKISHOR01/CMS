import { Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString, Matches } from 'class-validator';
import { JwtAuthGuard, Perm, Roles, RolesGuard } from '../common/auth';
import { Feature } from '../features/feature.guard';
import { RecordsService } from './records.service';

class ModelDto { @IsString() @Matches(/^[a-z][a-z0-9-]{0,39}$/) key: string; @IsObject() def: Record<string, unknown>; }
class RecordDto {
  @IsOptional() @IsObject() data?: Record<string, unknown>;
  @IsOptional() @IsBoolean() published?: boolean;
  @IsOptional() @IsInt() sort?: number;
}
const num = (v?: string) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** Collections are defined by the super admin; anyone granted the "records" tab edits the records. */
@Feature('records')
@Controller('data-models')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DataModelsController {
  constructor(private svc: RecordsService) {}
  @Get() @Perm('records') list() { return this.svc.models(); }
  @Get(':key') @Perm('records') one(@Param('key') key: string) { return this.svc.model(key); }
  @Post() @Roles('super_admin') create(@Body() b: ModelDto) { return this.svc.createModel(b.key, b.def); }
  @Put(':key') @Roles('super_admin') update(@Param('key') key: string, @Body() b: Record<string, unknown>) { return this.svc.updateModel(key, b); }
  @Delete(':key') @Roles('super_admin') remove(@Param('key') key: string) { return this.svc.deleteModel(key); }
}

@Feature('records')
@Controller('records')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('records')
export class RecordsController {
  constructor(private svc: RecordsService) {}
  @Get(':model') list(@Param('model') m: string, @Query() q: Record<string, string>) { return this.svc.list(m, { q: q.q, page: num(q.page), pageSize: num(q.pageSize) }); }
  @Post(':model') create(@Param('model') m: string, @Body() b: RecordDto) { return this.svc.create(m, { data: b.data ?? {}, published: b.published, sort: b.sort }); }
  @Put(':model/:id') update(@Param('model') m: string, @Param('id') id: string, @Body() b: RecordDto) { return this.svc.update(m, id, b); }
  @Delete(':model/:id') remove(@Param('model') m: string, @Param('id') id: string) { return this.svc.remove(m, id); }
}

@Feature('records')
@Controller('public/data')
export class PublicRecordsController {
  constructor(private svc: RecordsService) {}
  @Get(':model') async list(@Param('model') m: string, @Query() q: Record<string, string>) {
    const r = await this.svc.publicList(m, { q: q.q, page: num(q.page), pageSize: num(q.pageSize), sort: q.sort });
    if (!r) throw new NotFoundException('Not found');
    return r;
  }
  @Get(':model/:slug') async one(@Param('model') m: string, @Param('slug') slug: string) {
    const r = await this.svc.publicOne(m, slug);
    if (!r) throw new NotFoundException('Not found');
    return r;
  }
}
