import { Injectable, OnModuleInit } from '@nestjs/common';
import { DEFAULT_LOG_SETTINGS, LOG_LEVELS, LogSettings } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { parseJson } from '../common/json';
import { contains } from '../common/db';

export interface LogInput {
  level: (typeof LOG_LEVELS)[number]; type: 'audit' | 'request' | 'system'; action: string;
  userEmail?: string | null; message: string; meta?: unknown;
}

@Injectable()
export class LogsService implements OnModuleInit {
  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    this.cleanup().catch(() => undefined);
    setInterval(() => this.cleanup().catch(() => undefined), 24 * 3600 * 1000).unref();
  }

  async getSettings(): Promise<LogSettings> {
    const row = await this.prisma.setting.findUnique({ where: { key: 'logs' } });
    return { ...DEFAULT_LOG_SETTINGS, ...parseJson<Partial<LogSettings>>(row?.value, {}) };
  }

  async write(i: LogInput) {
    try {
      const s = await this.getSettings();
      if (LOG_LEVELS.indexOf(i.level) < LOG_LEVELS.indexOf(s.minLevel)) return;
      await this.prisma.log.create({
        data: { level: i.level, type: i.type, action: i.action, userEmail: i.userEmail ?? null,
          message: i.message, meta: i.meta ? JSON.stringify(i.meta) : null },
      });
    } catch { /* logging must never break a request */ }
  }

  async list(q: { page?: number; pageSize?: number; level?: string; type?: string; search?: string }) {
    const s = await this.getSettings();
    const pageSize = Math.min(Math.max(Number(q.pageSize) || s.pageSize, 1), 200);
    const page = Math.max(Number(q.page) || 1, 1);
    const where: any = {};
    if (q.level) where.level = q.level;
    if (q.type) where.type = q.type;
    if (q.search) where.OR = [{ message: contains(q.search) }, { userEmail: contains(q.search) }, { action: contains(q.search) }];
    const [total, items] = await Promise.all([
      this.prisma.log.count({ where }),
      this.prisma.log.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { items: items.map((l) => ({ ...l, meta: parseJson(l.meta, null) })), total, page, pageSize };
  }

  async cleanup() {
    const s = await this.getSettings();
    const cutoff = new Date(Date.now() - s.retentionDays * 86400 * 1000);
    return this.prisma.log.deleteMany({ where: { createdAt: { lt: cutoff } } });
  }

  clear() { return this.prisma.log.deleteMany({}); }
}
