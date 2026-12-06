import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { FormFieldDef, checkFormFields, validateSubmission } from '@cms/shared';
import { JwtAuthGuard, Perm, Roles, RolesGuard } from '../common/auth';
import { parseJson } from '../common/json';
import { contains } from '../common/db';
import { PrismaService } from '../prisma/prisma.service';
import { Feature } from '../features/feature.guard';
import { MasterService } from './master.service';

class CreateTypeDto {
  @Matches(/^[a-z0-9-]+$/, { message: 'key must be lowercase letters, digits or dashes' }) key: string;
  @IsString() @MaxLength(120) name: string;
}
class UpdateTypeDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsArray() fields?: FormFieldDef[];
  @IsOptional() @IsString() labelField?: string;
  @IsOptional() @IsBoolean() isPublic?: boolean;
}
class RecordDto {
  @IsObject() data: Record<string, unknown>;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsInt() sortOrder?: number;
}
class UpdateRecordDto {
  @IsOptional() @IsObject() data?: Record<string, unknown>;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsInt() sortOrder?: number;
}

const typeOut = (t: any) => ({ ...t, fields: parseJson<FormFieldDef[]>(t.fields, []) });
const recOut = (r: any) => ({ id: r.id, typeId: r.typeId, data: parseJson(r.data, {}), active: r.active, sortOrder: r.sortOrder, updatedAt: r.updatedAt });

/**
 * Types (schema): super_admin only. Records: admin and super_admin.
 * Reading the type list is allowed for admins so they can build record forms.
 */
@Feature('masterData')
@Controller('master')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('master') // records. List definitions (types) are super_admin only.
export class MasterController {
  constructor(private prisma: PrismaService, private master: MasterService) {}

  /* ---------- types ---------- */
  @Get('types') @Perm('master', 'forms', 'datasources') async types() {
    const rows = await this.prisma.masterType.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { records: true } } } });
    return rows.map(typeOut);
  }

  @Get('types/:id') @Perm('master', 'forms', 'datasources') async type(@Param('id') id: string) { return typeOut(await this.findType(id)); }

  @Post('types') @Roles('super_admin') async createType(@Body() b: CreateTypeDto) {
    if (await this.prisma.masterType.findUnique({ where: { key: b.key } })) throw new BadRequestException('A master list with this key already exists');
    const fields = [{ name: 'name', label: 'Name', type: 'text', required: true }];
    return typeOut(await this.prisma.masterType.create({ data: { key: b.key, name: b.name, fields: JSON.stringify(fields), labelField: 'name' } }));
  }

  @Patch('types/:id') @Roles('super_admin') async updateType(@Param('id') id: string, @Body() b: UpdateTypeDto) {
    const current = await this.findType(id);
    const data: any = { name: b.name, description: b.description, isPublic: b.isPublic };
    if (b.fields) {
      const problems = checkFormFields(b.fields);
      if (b.fields.some((f) => f.masterKey === current.key)) problems.push('A list cannot reference itself');
      if (problems.length) throw new BadRequestException(problems);
      data.fields = JSON.stringify(b.fields.map(({ name, label, type, placeholder, helpText, required, requiredMessage, options, masterKey, minLength, maxLength, min, max, pattern, patternMessage, width }) =>
        ({ name, label, type, placeholder, helpText, required, requiredMessage, options: masterKey ? undefined : options?.filter(Boolean), masterKey: masterKey || undefined, minLength, maxLength, min, max, pattern, patternMessage, width })));
    }
    const fields = (b.fields ?? parseJson<FormFieldDef[]>(current.fields, []));
    const label = b.labelField ?? (current.labelField || fields[0]?.name || '');
    if (label && !fields.some((f) => f.name === label)) throw new BadRequestException('Label field must be one of the fields');
    data.labelField = label;
    return typeOut(await this.prisma.masterType.update({ where: { id }, data }));
  }

  /** Blocked while a form field or data source still uses the list. Deleting also deletes its records. */
  @Delete('types/:id') @Roles('super_admin') async removeType(@Param('id') id: string) {
    const t = await this.findType(id);
    const usedBy: string[] = [];
    for (const f of await this.prisma.form.findMany({ select: { name: true, fields: true } })) if (f.fields.includes(`"masterKey":"${t.key}"`)) usedBy.push(`form "${f.name}"`);
    for (const o of await this.prisma.masterType.findMany({ where: { id: { not: id } }, select: { name: true, fields: true } })) if (o.fields.includes(`"masterKey":"${t.key}"`)) usedBy.push(`master list "${o.name}"`);
    for (const d of await this.prisma.dataSource.findMany({ where: { url: `master:${t.key}` }, select: { name: true } })) usedBy.push(`data source "${d.name}"`);
    if (usedBy.length) throw new BadRequestException(`Still used by: ${usedBy.join(', ')}. Remove those first.`);
    await this.prisma.masterType.delete({ where: { id } });
    return { ok: true };
  }

  /** Choices for a list, used by admin pickers. */
  @Get('lookup/:key') @Perm('master', 'forms', 'datasources', 'screens', 'content') lookup(@Param('key') key: string) { return this.master.options(key); }

  /* ---------- records ---------- */
  @Get('types/:id/records') async records(@Param('id') id: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('search') search?: string) {
    const size = Math.min(Math.max(Number(pageSize) || 20, 1), 200);
    const p = Math.max(Number(page) || 1, 1);
    const where: any = { typeId: id };
    if (search) where.data = contains(search);
    const [total, rows] = await Promise.all([
      this.prisma.masterRecord.count({ where }),
      this.prisma.masterRecord.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], skip: (p - 1) * size, take: size }),
    ]);
    return { total, page: p, pageSize: size, items: rows.map(recOut) };
  }

  @Post('types/:id/records') async createRecord(@Param('id') id: string, @Body() b: RecordDto) {
    const t = await this.findType(id);
    const values = await this.validate(t, b.data);
    await this.assertUnique(t, values);
    const last = await this.prisma.masterRecord.findFirst({ where: { typeId: id }, orderBy: { sortOrder: 'desc' } });
    return recOut(await this.prisma.masterRecord.create({
      data: { typeId: id, data: JSON.stringify(values), active: b.active ?? true, sortOrder: b.sortOrder ?? (last?.sortOrder ?? -1) + 1 },
    }));
  }

  @Patch('records/:rid') async updateRecord(@Param('rid') rid: string, @Body() b: UpdateRecordDto) {
    const rec = await this.prisma.masterRecord.findUnique({ where: { id: rid }, include: { type: true } });
    if (!rec) throw new NotFoundException('Record not found');
    const data: any = { active: b.active, sortOrder: b.sortOrder };
    if (b.data) {
      const values = await this.validate(rec.type, b.data);
      await this.assertUnique(rec.type, values, rid);
      data.data = JSON.stringify(values);
    }
    return recOut(await this.prisma.masterRecord.update({ where: { id: rid }, data }));
  }

  @Delete('records/:rid') async removeRecord(@Param('rid') rid: string) {
    await this.prisma.masterRecord.deleteMany({ where: { id: rid } });
    return { ok: true };
  }

  /* ---------- helpers ---------- */
  private async findType(id: string) {
    const t = await this.prisma.masterType.findUnique({ where: { id } });
    if (!t) throw new NotFoundException('Master list not found');
    return t;
  }

  /** Same validator the forms use, driven by the type's field schema. */
  private async validate(t: { fields: string }, data: Record<string, unknown>) {
    const fields = await this.master.resolveFields(parseJson<FormFieldDef[]>(t.fields, []));
    const r = validateSubmission(fields, data);
    if (!r.ok) throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: r.errors });
    return r.values;
  }

  /** Labels are the choice values in forms, so they must be unique within a list. */
  private async assertUnique(t: { id: string; labelField: string }, values: Record<string, unknown>, exceptId?: string) {
    const label = values[t.labelField];
    if (!t.labelField || label == null || label === '') return;
    const all = await this.prisma.masterRecord.findMany({ where: { typeId: t.id, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { data: true } });
    if (all.some((r) => String(parseJson<Record<string, unknown>>(r.data, {})[t.labelField]).toLowerCase() === String(label).toLowerCase()))
      throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: { [t.labelField]: `"${label}" already exists` } });
  }
}
