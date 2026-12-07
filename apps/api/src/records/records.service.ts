import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PublicRecord, RecordFieldDef, MODEL_KEY_RE, sanitizeModelDef, slugify, validateRecord } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { parseJson } from '../common/json';
import { contains } from '../common/db';

export const modelOut = (m: any) => ({ ...m, fields: parseJson<RecordFieldDef[]>(m.fields, []) });
const MAX_RECORDS_PER_MODEL = 50_000;

@Injectable()
export class RecordsService {
  constructor(private prisma: PrismaService) {}

  /* ------------------------------ models (super admin) ------------------------------ */
  async models() { return (await this.prisma.dataModel.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { records: true } } } })).map(modelOut); }
  async model(key: string) {
    const m = await this.prisma.dataModel.findUnique({ where: { key } });
    if (!m) throw new NotFoundException('Collection not found');
    return modelOut(m);
  }
  async createModel(key: string, input: any) {
    if (!MODEL_KEY_RE.test(key)) throw new BadRequestException('The key must be lowercase letters, digits or dashes, starting with a letter');
    if (['models', 'new'].includes(key)) throw new BadRequestException('Please choose another key');
    if (await this.prisma.dataModel.findUnique({ where: { key } })) throw new BadRequestException('A collection with this key already exists');
    const { value, errors } = sanitizeModelDef(input);
    if (!value) throw new BadRequestException(errors);
    return modelOut(await this.prisma.dataModel.create({ data: { key, ...value, fields: JSON.stringify(value.fields), enabled: input?.enabled !== false } }));
  }
  async updateModel(key: string, input: any) {
    const cur = await this.model(key);
    const { value, errors } = sanitizeModelDef({ ...cur, ...input });
    if (!value) throw new BadRequestException(errors);
    const saved = await this.prisma.dataModel.update({ where: { key }, data: { ...value, fields: JSON.stringify(value.fields), enabled: input?.enabled ?? cur.enabled } });
    // the title may now come from another field: keep the list/search copy in step
    if (cur.titleField !== value.titleField) {
      const recs = await this.prisma.dataRecord.findMany({ where: { modelId: saved.id }, select: { id: true, data: true } });
      for (const r of recs) await this.prisma.dataRecord.update({ where: { id: r.id }, data: { title: String(parseJson<any>(r.data, {})[value.titleField] ?? '').slice(0, 200) } });
    }
    return modelOut(saved);
  }
  async deleteModel(key: string) { await this.model(key); await this.prisma.dataModel.delete({ where: { key } }); return { ok: true }; }

  /* -------------------------------- records (dashboard) -------------------------------- */
  private async uniqueSlug(modelId: string, title: string, ignoreId?: string) {
    const base = slugify(title) || 'item';
    for (let i = 0; i < 50; i++) {
      const slug = i === 0 ? base : `${base}-${i + 1}`;
      const hit = await this.prisma.dataRecord.findUnique({ where: { modelId_slug: { modelId, slug } } });
      if (!hit || hit.id === ignoreId) return slug;
    }
    return `${base}-${Date.now().toString(36)}`;
  }
  private clean(model: any, data: Record<string, unknown>) {
    const { value, errors } = validateRecord(model.fields, data ?? {});
    if (Object.keys(errors).length) throw new BadRequestException({ message: Object.values(errors), errors });
    return value;
  }
  private recOut = (r: any) => ({ id: r.id, slug: r.slug, title: r.title, data: parseJson(r.data, {}), published: r.published, sort: r.sort, updatedAt: r.updatedAt });
  async list(key: string, q: { q?: string; page?: number; pageSize?: number }) {
    const m = await this.model(key);
    const pageSize = Math.min(Math.max(q.pageSize || 25, 1), 100); const page = Math.max(q.page || 1, 1);
    const where = { modelId: m.id, ...(q.q?.trim() ? { title: contains(q.q.trim().slice(0, 80)) } : {}) };
    const [rows, total] = await Promise.all([
      this.prisma.dataRecord.findMany({ where, orderBy: [{ sort: 'asc' }, { createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.dataRecord.count({ where }),
    ]);
    return { model: m, items: rows.map(this.recOut), total, page, pageSize };
  }
  async create(key: string, b: { data: Record<string, unknown>; published?: boolean; sort?: number }) {
    const m = await this.model(key);
    if ((await this.prisma.dataRecord.count({ where: { modelId: m.id } })) >= MAX_RECORDS_PER_MODEL) throw new BadRequestException('This collection is full');
    const data = this.clean(m, b.data);
    const title = String(data[m.titleField] ?? '').slice(0, 200);
    if (!title) throw new BadRequestException('The title is required');
    return this.recOut(await this.prisma.dataRecord.create({ data: { modelId: m.id, slug: await this.uniqueSlug(m.id, title), title, data: JSON.stringify(data), published: b.published !== false, sort: b.sort ?? 0 } }));
  }
  async update(key: string, id: string, b: { data?: Record<string, unknown>; published?: boolean; sort?: number }) {
    const m = await this.model(key);
    const cur = await this.prisma.dataRecord.findFirst({ where: { id, modelId: m.id } });
    if (!cur) throw new NotFoundException('Record not found');
    const patch: Record<string, unknown> = {};
    if (b.data) {
      const data = this.clean(m, b.data);
      const title = String(data[m.titleField] ?? '').slice(0, 200);
      if (!title) throw new BadRequestException('The title is required');
      Object.assign(patch, { data: JSON.stringify(data), title }); // the page address (slug) stays the same so links keep working
    }
    if (b.published !== undefined) patch.published = b.published;
    if (b.sort !== undefined) patch.sort = b.sort;
    return this.recOut(await this.prisma.dataRecord.update({ where: { id }, data: patch }));
  }
  async remove(key: string, id: string) {
    const m = await this.model(key);
    const r = await this.prisma.dataRecord.deleteMany({ where: { id, modelId: m.id } });
    if (!r.count) throw new NotFoundException('Record not found');
    return { ok: true };
  }

  /* ------------------------------------- public ------------------------------------- */
  private toPublic(m: any, r: any): PublicRecord {
    const data = parseJson<Record<string, any>>(r.data, {});
    return { id: r.id, slug: r.slug, title: r.title, subtitle: m.subtitleField && data[m.subtitleField] != null ? String(data[m.subtitleField]) : null, image: m.imageField ? data[m.imageField] ?? null : null, data };
  }
  /** null when the collection is missing, switched off or not public: callers answer 404 / drop the widget. */
  async publicModel(key: string) {
    const m = await this.prisma.dataModel.findUnique({ where: { key } });
    return m && m.enabled && m.publicRead ? modelOut(m) : null;
  }
  async publicList(key: string, q: { q?: string; page?: number; pageSize?: number; sort?: string; limit?: number }) {
    const m = await this.publicModel(key);
    if (!m) return null;
    const pageSize = Math.min(Math.max(q.pageSize || q.limit || 12, 1), 50); const page = Math.max(q.page || 1, 1);
    const where = { modelId: m.id, published: true, ...(q.q?.trim() ? { title: contains(q.q.trim().slice(0, 80)) } : {}) };
    const orderBy = q.sort === 'newest' ? [{ createdAt: 'desc' as const }] : q.sort === 'title' ? [{ title: 'asc' as const }] : [{ sort: 'asc' as const }, { createdAt: 'desc' as const }];
    const [rows, total] = await Promise.all([this.prisma.dataRecord.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }), this.prisma.dataRecord.count({ where })]);
    return { model: { key: m.key, name: m.name, pluralName: m.pluralName, description: m.description, fields: m.fields }, items: rows.map((r) => this.toPublic(m, r)), total, page, pageSize };
  }
  async publicOne(key: string, slug: string) {
    const m = await this.publicModel(key);
    if (!m) return null;
    const r = await this.prisma.dataRecord.findFirst({ where: { modelId: m.id, slug, published: true } });
    return r ? { model: { key: m.key, name: m.name, pluralName: m.pluralName, fields: m.fields, titleField: m.titleField, imageField: m.imageField }, item: this.toPublic(m, r) } : null;
  }
}
