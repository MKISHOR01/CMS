import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const RETENTION_DAYS = 400;
export const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);

export interface EventInput { type: 'view' | 'click'; platform: 'web' | 'mobile'; screenKey: string; widgetId?: string; label?: string }

/** Counts only. No IP, no user id, no device id are stored. */
@Injectable()
export class AnalyticsService implements OnModuleInit {
  private known = new Map<string, number>(); // screen key -> expiry, avoids a DB lookup per event
  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    const run = () => this.prisma.analyticsDaily.deleteMany({ where: { day: { lt: dayOf(new Date(Date.now() - RETENTION_DAYS * 86400_000)) } } }).catch(() => undefined);
    run(); setInterval(run, 24 * 3600_000).unref();
  }

  private async screenExists(key: string) {
    const hit = this.known.get(key);
    if (hit && hit > Date.now()) return true;
    const ok = !!(await this.prisma.screen.findUnique({ where: { key }, select: { id: true } }));
    if (ok) this.known.set(key, Date.now() + 60_000);
    return ok;
  }

  async record(e: EventInput) {
    if (!(await this.screenExists(e.screenKey))) return false;
    const where = { day_type_platform_screenKey_widgetId_label: { day: dayOf(), type: e.type, platform: e.platform, screenKey: e.screenKey, widgetId: e.widgetId ?? '', label: (e.label ?? '').slice(0, 80) } };
    await this.prisma.analyticsDaily.upsert({ where, update: { count: { increment: 1 } }, create: { ...where.day_type_platform_screenKey_widgetId_label, count: 1 } });
    return true;
  }

  async summary(days: number) {
    const from = dayOf(new Date(Date.now() - (days - 1) * 86400_000));
    const rows = await this.prisma.analyticsDaily.findMany({ where: { day: { gte: from } } });
    const screens = await this.prisma.screen.findMany({ select: { key: true, name: true } });
    const screenName = new Map(screens.map((s) => [s.key, s.name]));
    const widgetIds = Array.from(new Set(rows.map((r) => r.widgetId).filter(Boolean)));
    const widgets = await this.prisma.widget.findMany({ where: { id: { in: widgetIds } }, select: { id: true, name: true, type: true } });
    const widgetName = new Map(widgets.map((w) => [w.id, w.name || w.type]));

    const daily = new Map<string, { day: string; views: number; clicks: number }>();
    for (let i = 0; i < days; i++) { const d = dayOf(new Date(Date.now() - (days - 1 - i) * 86400_000)); daily.set(d, { day: d, views: 0, clicks: 0 }); }
    const byScreen = new Map<string, { screenKey: string; name: string; views: number; clicks: number }>();
    const byItem = new Map<string, { screenKey: string; screen: string; widget: string; label: string; clicks: number }>();
    const platforms = { web: 0, mobile: 0 };
    let views = 0, clicks = 0;

    for (const r of rows) {
      const d = daily.get(r.day); const isView = r.type === 'view';
      if (isView) { views += r.count; if (d) d.views += r.count; platforms[r.platform as 'web' | 'mobile'] += r.count; } else { clicks += r.count; if (d) d.clicks += r.count; }
      const s = byScreen.get(r.screenKey) ?? { screenKey: r.screenKey, name: screenName.get(r.screenKey) ?? r.screenKey, views: 0, clicks: 0 };
      if (isView) s.views += r.count; else s.clicks += r.count;
      byScreen.set(r.screenKey, s);
      if (!isView) {
        const k = `${r.screenKey}|${r.widgetId}|${r.label}`;
        const it = byItem.get(k) ?? { screenKey: r.screenKey, screen: screenName.get(r.screenKey) ?? r.screenKey, widget: widgetName.get(r.widgetId) ?? '(removed section)', label: r.label || '(unnamed)', clicks: 0 };
        it.clicks += r.count; byItem.set(k, it);
      }
    }

    // form results come straight from the saved entries, so they are exact
    const since = new Date(Date.now() - (days - 1) * 86400_000); since.setUTCHours(0, 0, 0, 0);
    const forms = await this.prisma.form.findMany({ select: { id: true, key: true, name: true } });
    const subs = await this.prisma.formSubmission.findMany({ where: { createdAt: { gte: since } }, select: { formId: true }, take: 100000 });
    const perForm = new Map<string, number>();
    for (const s of subs) perForm.set(s.formId, (perForm.get(s.formId) ?? 0) + 1);

    return {
      days, totals: { views, clicks, formEntries: subs.length, clickRate: views ? Math.round((clicks / views) * 1000) / 10 : 0 }, platforms,
      daily: Array.from(daily.values()),
      screens: Array.from(byScreen.values()).sort((a, b) => b.views - a.views).slice(0, 20),
      items: Array.from(byItem.values()).sort((a, b) => b.clicks - a.clicks).slice(0, 30),
      forms: forms.map((f) => ({ key: f.key, name: f.name, entries: perForm.get(f.id) ?? 0 })).sort((a, b) => b.entries - a.entries),
    };
  }
}
