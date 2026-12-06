import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { WIDGET_CATALOG, WidgetType, sanitizeAnimation } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { buildSnapshot, parseJson, toJson, widgetToDto } from '../common/json';
import { randomToken } from '../common/crypto';

@Injectable()
export class ScreensService {
  constructor(private prisma: PrismaService) {}

  list() {
    return this.prisma.screen.findMany({
      orderBy: [{ navOrder: 'asc' }, { createdAt: 'asc' }],
      include: { _count: { select: { widgets: true } } },
    });
  }

  async get(id: string) {
    const s = await this.prisma.screen.findUnique({ where: { id }, include: { widgets: { orderBy: { order: 'asc' } } } });
    if (!s) throw new NotFoundException('Screen not found');
    return { ...s, widgets: s.widgets.map(widgetToDto) };
  }

  create(d: any) { return this.prisma.screen.create({ data: d }); }
  update(id: string, d: any) { return this.prisma.screen.update({ where: { id }, data: d }); }
  async remove(id: string) { await this.prisma.screen.delete({ where: { id } }); return { ok: true }; }

  /** The frozen copy of the current draft (what a publish or a publish request captures). */
  async snapshotOf(id: string) {
    const s = await this.get(id);
    return buildSnapshot(s, s.widgets);
  }

  /** Writes a snapshot as the next immutable version and makes it live. */
  async publishSnapshot(id: string, snapshot: unknown, by?: string) {
    const version = (await this.prisma.screenVersion.count({ where: { screenId: id } })) + 1;
    await this.prisma.screenVersion.create({ data: { screenId: id, version, snapshot: JSON.stringify(snapshot), createdBy: by } });
    await this.prisma.screen.update({ where: { id }, data: { publishedVersion: version } });
    return { version };
  }

  async publish(id: string, by?: string) { return this.publishSnapshot(id, await this.snapshotOf(id), by); }

  /* ---- preview links ---- */
  async createPreviewLink(id: string, hours: number, by: string) {
    await this.get(id);
    const token = randomToken(24);
    const expiresAt = new Date(Date.now() + hours * 3600_000);
    await this.prisma.previewToken.create({ data: { screenId: id, token, expiresAt, createdBy: by } });
    await this.prisma.previewToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }); // tidy up expired ones
    return { token, expiresAt };
  }
  async revokePreviewLinks(id: string) { await this.prisma.previewToken.deleteMany({ where: { screenId: id } }); return { ok: true }; }

  versions(id: string) {
    return this.prisma.screenVersion.findMany({
      where: { screenId: id }, orderBy: { version: 'desc' }, select: { id: true, version: true, createdBy: true, createdAt: true },
    });
  }

  /** Replace the editable widgets with those from a past version (does not publish). */
  async rollback(id: string, version: number) {
    const v = await this.prisma.screenVersion.findUnique({ where: { screenId_version: { screenId: id, version } } });
    if (!v) throw new NotFoundException('Version not found');
    const snap = parseJson<any>(v.snapshot, {});
    const widgets: any[] = snap.editor ?? [];
    await this.prisma.$transaction([
      this.prisma.widget.deleteMany({ where: { screenId: id } }),
      ...widgets.map((w, i) => this.prisma.widget.create({
        data: { screenId: id, type: w.type, name: w.name, order: i, visible: w.visible,
          props: toJson(w.props), style: toJson(w.style), responsive: toJson(w.responsive), dataSourceId: w.dataSourceId,
          startAt: w.startAt ? new Date(w.startAt) : null, endAt: w.endAt ? new Date(w.endAt) : null, translations: toJson(w.translations) },
      })),
    ]);
    return this.get(id);
  }

  async unpublish(id: string) {
    await this.prisma.screen.update({ where: { id }, data: { publishedVersion: null } });
    return { ok: true };
  }

  /* ---- widgets ---- */
  async addWidget(screenId: string, type: WidgetType, name?: string) {
    const entry = WIDGET_CATALOG[type];
    if (!entry) throw new BadRequestException('Unknown widget type');
    const last = await this.prisma.widget.findFirst({ where: { screenId }, orderBy: { order: 'desc' } });
    const w = await this.prisma.widget.create({
      data: { screenId, type, name: name ?? entry.label, order: (last?.order ?? -1) + 1, props: toJson(entry.defaults) },
    });
    return widgetToDto(w);
  }

  async updateWidget(id: string, d: any) {
    const current = await this.prisma.widget.findUnique({ where: { id }, select: { startAt: true, endAt: true } });
    if (!current) throw new NotFoundException('Widget not found');
    const data: any = {};
    for (const k of ['name', 'visible', 'dataSourceId']) if (d[k] !== undefined) data[k] = d[k];
    if (d.style && typeof d.style === 'object' && d.style.animation !== undefined) {
      const a = sanitizeAnimation(d.style.animation);
      if (a.errors.length) throw new BadRequestException(a.errors);
      const { animation, ...rest } = d.style;
      d = { ...d, style: Object.keys(a.value).length ? { ...rest, animation: a.value } : rest };
    }
    for (const k of ['props', 'style', 'responsive', 'translations']) if (d[k] !== undefined) data[k] = toJson(d[k]);
    this.applySchedule(data, d, current);
    return widgetToDto(await this.prisma.widget.update({ where: { id }, data }));
  }

  /** Parses startAt/endAt (ISO string or null to clear) and checks the window makes sense. */
  private applySchedule(data: any, d: { startAt?: string | null; endAt?: string | null }, current?: { startAt: Date | null; endAt: Date | null }) {
    if (d.startAt !== undefined) data.startAt = d.startAt ? new Date(d.startAt) : null;
    if (d.endAt !== undefined) data.endAt = d.endAt ? new Date(d.endAt) : null;
    const s = data.startAt !== undefined ? data.startAt : current?.startAt;
    const e = data.endAt !== undefined ? data.endAt : current?.endAt;
    if (s && e && e <= s) throw new BadRequestException('The end time must be after the start time');
  }

  async widgetType(id: string): Promise<string> {
    const w = await this.prisma.widget.findUnique({ where: { id }, select: { type: true } });
    if (!w) throw new NotFoundException('Widget not found');
    return w.type;
  }

  /** Content-only edit: merge validated props over the existing ones and optionally show/hide. */
  async updateWidgetContent(id: string, d: { props?: Record<string, unknown>; visible?: boolean; startAt?: string | null; endAt?: string | null; translations?: Record<string, unknown> }) {
    const w = await this.prisma.widget.findUnique({ where: { id } });
    if (!w) throw new NotFoundException('Widget not found');
    const data: any = {};
    if (d.props) data.props = toJson({ ...parseJson<Record<string, unknown>>(w.props, {}), ...d.props });
    if (typeof d.visible === 'boolean') data.visible = d.visible;
    if (d.translations) data.translations = toJson({ ...parseJson<Record<string, unknown>>(w.translations, {}), ...d.translations });
    this.applySchedule(data, d, w);
    return widgetToDto(await this.prisma.widget.update({ where: { id }, data }));
  }

  async duplicateWidget(id: string) {
    const w = await this.prisma.widget.findUnique({ where: { id } });
    if (!w) throw new NotFoundException();
    const { id: _id, createdAt, updatedAt, ...rest } = w;
    await this.prisma.widget.updateMany({ where: { screenId: w.screenId, order: { gt: w.order } }, data: { order: { increment: 1 } } });
    return widgetToDto(await this.prisma.widget.create({ data: { ...rest, order: w.order + 1, name: `${w.name ?? w.type} copy` } }));
  }

  async removeWidget(id: string) { await this.prisma.widget.delete({ where: { id } }); return { ok: true }; }

  async reorder(screenId: string, ids: string[]) {
    await this.prisma.$transaction(
      ids.map((id, order) => this.prisma.widget.updateMany({ where: { id, screenId }, data: { order } })),
    );
    return { ok: true };
  }
}
