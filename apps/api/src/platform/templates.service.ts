import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { WIDGET_CATALOG, WidgetType } from '@cms/shared';
import { PrismaClient } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FeaturesService } from '../features/features.service';
import { SettingsService } from '../settings/settings.service';
import { ScreensService } from '../screens/screens.service';
import { RecordsService } from '../records/records.service';
import { BookingsService } from '../bookings/bookings.service';
import { StoreService } from '../store/store.service';
import { seedFoodDemo } from './food-demo';
import { TEMPLATES, Template } from './templates';

@Injectable()
export class TemplatesService {
  constructor(private prisma: PrismaService, private features: FeaturesService, private settings: SettingsService, private screens: ScreensService, private records: RecordsService, private bookings: BookingsService, private store: StoreService) {}
  list() { return TEMPLATES.map(({ models, screens, ...t }) => ({ ...t, collections: models.map((m) => m.key), pages: screens.map((s) => s.key) })); }

  /** Adds what the template needs and does not exist yet. Returns a readable list of what happened. */
  async apply(key: string, opts: { makeHome?: boolean } = {}) {
    const t: Template | undefined = TEMPLATES.find((x) => x.key === key);
    if (!t) throw new NotFoundException('Template not found');
    const done: string[] = []; const skipped: string[] = [];
    // switches first: the pieces below sit behind them
    const flags = await this.features.flags();
    const turnOn = t.features.filter((f) => !flags[f]);
    if (turnOn.length) { await this.features.set(Object.fromEntries(turnOn.map((f) => [f, true]))); done.push(`Turned on: ${turnOn.join(', ')}`); }

    for (const m of t.models) {
      if (await this.prisma.dataModel.findUnique({ where: { key: m.key } })) { skipped.push(`Collection "${m.key}" already exists, left as it is`); continue; }
      await this.records.createModel(m.key, m.def);
      for (const [i, r] of m.records.entries()) await this.records.create(m.key, { data: r, sort: i });
      done.push(`Collection "${m.key}" with ${m.records.length} sample records`);
    }
    if (t.services?.length) {
      if ((await this.prisma.bookableService.count()) > 0) skipped.push('Bookable services already exist, left as they are');
      else { for (const s of t.services) await this.bookings.createService(s); done.push(`${t.services.length} sample bookable services`); }
    }
    if (t.products?.length) {
      if ((await this.prisma.product.count()) > 0) skipped.push('Store products already exist, left as they are');
      else {
        const cats = new Map<string, string>();
        for (const p of t.products) {
          if (p.category && !cats.has(p.category)) cats.set(p.category, (await this.store.createCategory(p.category)).id);
          const { category, ...rest } = p;
          await this.store.createProduct({ ...rest, ...(category ? { categoryId: cats.get(category) } : {}) });
        }
        done.push(`${t.products.length} sample products in ${cats.size} categories`);
      }
    }
    for (const s of t.screens) {
      if (await this.prisma.screen.findUnique({ where: { key: s.key } })) { skipped.push(`Page "${s.key}" already exists, left as it is`); continue; }
      const screen = await this.screens.create({ key: s.key, name: s.name, title: s.title, showInNav: true, navOrder: 50 });
      for (const w of s.widgets) {
        const entry = WIDGET_CATALOG[w.type as WidgetType];
        if (!entry) throw new BadRequestException(`Template uses unknown widget "${w.type}"`);
        const added = await this.screens.addWidget(screen.id, w.type as WidgetType);
        await this.screens.updateWidget(added.id, { props: { ...entry.defaults, ...w.props }, ...(w.style ? { style: w.style } : {}) });
      }
      await this.screens.publish(screen.id, 'template');
      done.push(`Page "${s.key}" published`);
    }
    if (t.food) {
      const r = await seedFoodDemo(this.prisma as unknown as PrismaClient, { setHome: !!opts.makeHome });
      done.push(r.added ? `${r.added} demo restaurants added` : 'Demo restaurants already exist', `Restaurant staff login: ${r.staffEmail}`);
    } else if (opts.makeHome && t.homeScreen) {
      const site = await this.settings.site();
      if (site.homeScreenKey !== t.homeScreen) {
        await this.settings.set('site', { homeScreenKey: t.homeScreen });
        done.push(`"${t.homeScreen}" is now the home page (previously "${site.homeScreenKey}")`);
      }
    }
    return { template: t.key, done, skipped };
  }
}
