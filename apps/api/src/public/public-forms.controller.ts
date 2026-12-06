import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Post, Req, HttpException, HttpStatus } from '@nestjs/common';
import { FormFieldDef, PublicForm, validateSubmission } from '@cms/shared';
import { parseJson } from '../common/json';
import { PrismaService } from '../prisma/prisma.service';
import { Feature } from '../features/feature.guard';
import { MasterService } from '../master/master.service';
import { FormNotifier } from '../forms/forms.notifier';

const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 5; // submissions per visitor per form per minute

@Feature('forms')
@Controller('public/forms')
export class PublicFormsController {
  private hits = new Map<string, number[]>(); // in-memory limiter; use Redis if you run several API instances
  constructor(private prisma: PrismaService, private master: MasterService, private notifier: FormNotifier) {}

  private async load(key: string) {
    const f = await this.prisma.form.findUnique({ where: { key } });
    if (!f || !f.enabled) throw new NotFoundException('Form not available');
    return f;
  }

  @Get(':key')
  async definition(@Param('key') key: string): Promise<PublicForm> {
    const f = await this.load(key);
    return { key: f.key, name: f.name, description: f.description, submitLabel: f.submitLabel, successMessage: f.successMessage, fields: await this.master.resolveFields(parseJson<FormFieldDef[]>(f.fields, [])) };
  }

  @Post(':key/submit') @HttpCode(200)
  async submit(@Param('key') key: string, @Body() body: Record<string, any>, @Req() req: any) {
    const f = await this.load(key);

    const id = `${req.ip}|${key}`;
    const now = Date.now();
    const recent = (this.hits.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
    if (recent.length >= MAX_PER_WINDOW) throw new HttpException('Too many submissions. Please wait a minute.', HttpStatus.TOO_MANY_REQUESTS);
    recent.push(now);
    this.hits.set(id, recent);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (!v.some((t) => now - t < WINDOW_MS)) this.hits.delete(k);

    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('Invalid body');
    // honeypot: real users never fill this hidden field. Pretend success so bots learn nothing.
    if (typeof body._hp === 'string' && body._hp.length > 0) return { ok: true, message: f.successMessage };

    const fields = await this.master.resolveFields(parseJson<FormFieldDef[]>(f.fields, []));
    const result = validateSubmission(fields, body);
    if (!result.ok) throw new BadRequestException({ statusCode: 400, message: 'Validation failed', errors: result.errors });

    await this.prisma.formSubmission.create({ data: { formId: f.id, data: JSON.stringify(result.values) } });
    this.notifier.notify(f, fields, result.values).catch(() => undefined); // after the response: the visitor never waits for email/webhook
    return { ok: true, message: f.successMessage };
  }
}
