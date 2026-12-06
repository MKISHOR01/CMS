import { Injectable } from '@nestjs/common';
import { FormFieldDef } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { parseJson } from '../common/json';

/** Read access to master data for forms, data sources and the public API. */
@Injectable()
export class MasterService {
  constructor(private prisma: PrismaService) {}

  /** Active records of a type as plain objects, in display order. Unknown type gives []. */
  async rows(key: string): Promise<Record<string, any>[]> {
    const t = await this.prisma.masterType.findUnique({ where: { key } });
    if (!t) return [];
    const recs = await this.prisma.masterRecord.findMany({ where: { typeId: t.id, active: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
    return recs.map((r) => ({ id: r.id, ...parseJson<Record<string, any>>(r.data, {}) }));
  }

  /** Label values of active records, used as select / radio choices. */
  async options(key: string): Promise<string[]> {
    const t = await this.prisma.masterType.findUnique({ where: { key } });
    if (!t?.labelField) return [];
    return (await this.rows(key)).map((r) => r[t.labelField]).filter((v) => v != null && v !== '').map(String);
  }

  /** Fills `options` for every field bound to a master type. */
  resolveFields(fields: FormFieldDef[]): Promise<FormFieldDef[]> {
    return Promise.all(fields.map(async (f) => (f.masterKey ? { ...f, options: await this.options(f.masterKey) } : f)));
  }
}
