import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Min } from 'class-validator';
import { JwtAuthGuard, Perm, RolesGuard } from '../common/auth';
import { parseJson, toJson } from '../common/json';
import { PrismaService } from '../prisma/prisma.service';
import { Feature } from '../features/feature.guard';
import { DataSourcesService } from './datasources.service';

const URL_RE = /^(https?:\/\/\S+|master:[a-z0-9-]+)$/;

class DataSourceDto {
  @IsString() name: string;
  @Matches(URL_RE, { message: 'url must be http(s)://… or master:<list-key>' }) url: string;
  @IsOptional() @IsIn(['GET', 'POST']) method?: string;
  @IsOptional() @IsObject() headers?: Record<string, string>;
  @IsOptional() @IsString() dataPath?: string;
  @IsOptional() @IsInt() @Min(0) ttlSeconds?: number;
}
class UpdateDataSourceDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @Matches(URL_RE, { message: 'url must be http(s)://… or master:<list-key>' }) url?: string;
  @IsOptional() @IsIn(['GET', 'POST']) method?: string;
  @IsOptional() @IsObject() headers?: Record<string, string>;
  @IsOptional() @IsString() dataPath?: string;
  @IsOptional() @IsInt() @Min(0) ttlSeconds?: number;
}
const out = (d: any) => ({ ...d, headers: parseJson(d.headers, {}) });

@Feature('dataSources')
@Controller('datasources')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('datasources')
export class DataSourcesController {
  constructor(private prisma: PrismaService, private ds: DataSourcesService) {}

  @Get() @Perm('datasources', 'screens') async list() { return (await this.prisma.dataSource.findMany({ orderBy: { name: 'asc' } })).map(out); }

  @Post()
  async create(@Body() b: DataSourceDto) { return out(await this.prisma.dataSource.create({ data: { ...b, headers: toJson(b.headers) } })); }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() b: UpdateDataSourceDto) {
    const data: any = { ...b };
    if (b.headers) data.headers = toJson(b.headers);
    this.ds.invalidate(id);
    return out(await this.prisma.dataSource.update({ where: { id }, data }));
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    await this.prisma.widget.updateMany({ where: { dataSourceId: id }, data: { dataSourceId: null } });
    await this.prisma.dataSource.delete({ where: { id } });
    this.ds.invalidate(id);
    return { ok: true };
  }

  /** Fetch the live response so admins can verify the data path. */
  @Post(':id/test')
  test(@Param('id') id: string) { return this.ds.fetchItems(id, true); }
}
