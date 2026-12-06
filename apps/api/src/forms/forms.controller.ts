import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { FormFieldDef, checkFormFields, validateSubmission } from '@cms/shared';
import { JwtAuthGuard, Perm, Roles, RolesGuard } from '../common/auth';
import { MasterService } from '../master/master.service';
import { FormNotifier } from './forms.notifier';
import { assertSafeUrl } from '../common/safe-url';
import { parseJson } from '../common/json';
import { PrismaService } from '../prisma/prisma.service';
import { Feature } from '../features/feature.guard';

class CreateFormDto {
  @Matches(/^[a-z0-9-]+$/, { message: 'key must be lowercase letters, digits or dashes' }) key: string;
  @IsString() @MaxLength(120) name: string;
}
class UpdateSubmissionDto {
  @IsOptional() @IsObject() data?: Record<string, unknown>;
  @IsOptional() @IsIn(['new', 'read', 'done']) status?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
class UpdateFormDto {
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(60) submitLabel?: string;
  @IsOptional() @IsString() @MaxLength(500) successMessage?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsArray() fields?: FormFieldDef[];
  /** comma separated, max 5 */
  @IsOptional() @IsString() @MaxLength(500) notifyEmails?: string;
  @IsOptional() @IsString() @MaxLength(500) webhookUrl?: string;
  /** send '' to remove, omit to keep */
  @IsOptional() @IsString() @MaxLength(200) webhookSecret?: string;
}

// the webhook secret is write-only: the dashboard learns only whether one is set
export const formOut = ({ webhookSecret, ...f }: any) => ({ ...f, fields: parseJson<FormFieldDef[]>(f.fields, []), hasWebhookSecret: !!webhookSecret });
const EMAIL_RE = /^[^\s@,]+@[^\s@,]+\.[^\s@,]{2,}$/;

/** Escape for CSV and neutralise spreadsheet formulas (=, +, -, @) injected by form visitors. */
const csv = (v: unknown) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

@Feature('forms')
@Controller('forms')
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('forms') // builder tab. Submissions have their own tab because they hold personal data.
export class FormsController {
  constructor(private prisma: PrismaService, private master: MasterService, private notifier: FormNotifier) {}

  @Get() @Perm('forms', 'submissions', 'screens', 'content') async list() {
    const rows = await this.prisma.form.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { submissions: true } } } });
    const fresh = await this.prisma.formSubmission.groupBy({ by: ['formId'], where: { status: 'new' }, _count: { _all: true } });
    const newBy = new Map(fresh.map((g) => [g.formId, g._count._all]));
    return rows.map((r) => ({ ...formOut(r), newSubmissions: newBy.get(r.id) ?? 0 }));
  }

  @Get(':id') @Perm('forms', 'submissions') async get(@Param('id') id: string) {
    const f = await this.prisma.form.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('Form not found');
    return formOut(f);
  }

  @Post() async create(@Body() b: CreateFormDto) {
    if (await this.prisma.form.findUnique({ where: { key: b.key } })) throw new BadRequestException('A form with this key already exists');
    return formOut(await this.prisma.form.create({
      data: { key: b.key, name: b.name, fields: JSON.stringify([{ name: 'name', label: 'Name', type: 'text', required: true }, { name: 'email', label: 'Email', type: 'email', required: true }]) },
    }));
  }

  @Patch(':id') async update(@Param('id') id: string, @Body() b: UpdateFormDto) {
    const data: any = { ...b };
    if (b.notifyEmails !== undefined) {
      const list = b.notifyEmails.split(',').map((x) => x.trim()).filter(Boolean);
      if (list.length > 5) throw new BadRequestException('Use at most 5 notification emails');
      const badMail = list.find((x) => !EMAIL_RE.test(x));
      if (badMail) throw new BadRequestException(`"${badMail}" is not a valid email`);
      data.notifyEmails = list.join(', ') || null;
    }
    if (b.webhookUrl !== undefined) {
      if (b.webhookUrl.trim()) {
        try { await assertSafeUrl(b.webhookUrl.trim()); } catch (e) { throw new BadRequestException(`Webhook URL: ${(e as Error).message}`); }
        data.webhookUrl = b.webhookUrl.trim();
      } else data.webhookUrl = null;
    }
    if (b.webhookSecret !== undefined) data.webhookSecret = b.webhookSecret || null;
    if (b.fields) {
      const problems = checkFormFields(b.fields);
      if (problems.length) throw new BadRequestException(problems);
      // keep only known properties so arbitrary JSON cannot be stored
      data.fields = JSON.stringify(b.fields.map(({ name, label, type, placeholder, helpText, required, requiredMessage, options, masterKey, minLength, maxLength, min, max, pattern, patternMessage, width }) =>
        ({ name, label, type, placeholder, helpText, required, requiredMessage, options: masterKey ? undefined : options?.filter(Boolean), masterKey: masterKey || undefined, minLength, maxLength, min, max, pattern, patternMessage, width })));
    }
    return formOut(await this.prisma.form.update({ where: { id }, data }));
  }

  /** Deleting a form also deletes all its submissions. */
  @Delete(':id') @Roles('super_admin') async remove(@Param('id') id: string) {
    await this.prisma.form.delete({ where: { id } });
    return { ok: true };
  }

  @Get(':id/submissions') @Perm('submissions') async submissions(@Param('id') id: string, @Query('page') page?: string, @Query('pageSize') pageSize?: string, @Query('status') status?: string) {
    const size = Math.min(Math.max(Number(pageSize) || 20, 1), 200);
    const p = Math.max(Number(page) || 1, 1);
    const [total, rows] = await Promise.all([
      this.prisma.formSubmission.count({ where: { formId: id, ...(status ? { status } : {}) } }),
      this.prisma.formSubmission.findMany({ where: { formId: id, ...(status ? { status } : {}) }, orderBy: { createdAt: 'desc' }, skip: (p - 1) * size, take: size }),
    ]);
    return { total, page: p, pageSize: size, items: rows.map((r) => ({ id: r.id, createdAt: r.createdAt, updatedAt: r.updatedAt, status: r.status, note: r.note, data: parseJson(r.data, {}) })) };
  }

  /** Sends a sample email/webhook so the setup can be checked without waiting for a real entry. */
  @Post(':id/test-notify') @HttpCode(200)
  async testNotify(@Param('id') id: string) {
    const f = await this.prisma.form.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('Form not found');
    const fields = await this.master.resolveFields(parseJson<FormFieldDef[]>(f.fields, []));
    const sample = Object.fromEntries(fields.map((x) => [x.name, x.type === 'checkbox' ? true : x.type === 'number' ? 1 : x.options?.[0] ?? (x.type === 'email' ? 'test@example.com' : 'Sample text')]));
    return this.notifier.notify(f, fields, sample, true);
  }

  /** Update the values (validated against the form), the status or the note. */
  @Patch(':id/submissions/:sid') @Perm('submissions')
  async updateSubmission(@Param('id') id: string, @Param('sid') sid: string, @Body() b: UpdateSubmissionDto) {
    const sub = await this.prisma.formSubmission.findFirst({ where: { id: sid, formId: id }, include: { form: true } });
    if (!sub) throw new NotFoundException('Submission not found');
    const data: any = { status: b.status, note: b.note };
    if (b.data) {
      const fields = await this.master.resolveFields(parseJson<FormFieldDef[]>(sub.form.fields, []));
      const r = validateSubmission(fields, b.data);
      if (!r.ok) throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: r.errors });
      data.data = JSON.stringify(r.values);
    }
    const u = await this.prisma.formSubmission.update({ where: { id: sid }, data });
    return { id: u.id, createdAt: u.createdAt, updatedAt: u.updatedAt, status: u.status, note: u.note, data: parseJson(u.data, {}) };
  }

  @Delete(':id/submissions/:sid') @Perm('submissions') async removeSubmission(@Param('id') id: string, @Param('sid') sid: string) {
    await this.prisma.formSubmission.deleteMany({ where: { id: sid, formId: id } });
    return { ok: true };
  }

  @Get(':id/export') @Perm('submissions') @Header('Content-Type', 'text/csv; charset=utf-8')
  async export(@Param('id') id: string) {
    const f = await this.prisma.form.findUnique({ where: { id } });
    if (!f) throw new NotFoundException('Form not found');
    const fields = parseJson<FormFieldDef[]>(f.fields, []);
    const rows = await this.prisma.formSubmission.findMany({ where: { formId: id }, orderBy: { createdAt: 'desc' }, take: 50000 });
    const head = ['Submitted at', ...fields.map((x) => x.label)].map(csv).join(',');
    const body = rows.map((r) => {
      const d = parseJson<Record<string, unknown>>(r.data, {});
      return [r.createdAt.toISOString(), ...fields.map((x) => d[x.name])].map(csv).join(',');
    });
    return [head, ...body].join('\r\n');
  }
}
