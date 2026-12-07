import { Injectable } from '@nestjs/common';
import { AnimationSettings, BookingSettings, CommerceSettings, DEFAULT_STORE_SETTINGS, StoreSettings, DEFAULT_BOOKING_SETTINGS, DEFAULT_ANIMATION_SETTINGS, DEFAULT_COMMERCE, DEFAULT_LAYOUT, DEFAULT_LOG_SETTINGS, DEFAULT_SITE, LayoutSettings, DEFAULT_THEME, LogSettings, SiteSettings, Theme } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { FeaturesService } from '../features/features.service';
import { parseJson } from '../common/json';

const DEFAULTS: Record<string, unknown> = { theme: DEFAULT_THEME, logs: DEFAULT_LOG_SETTINGS, site: DEFAULT_SITE, layout: DEFAULT_LAYOUT, animations: DEFAULT_ANIMATION_SETTINGS, commerce: DEFAULT_COMMERCE, bookings: DEFAULT_BOOKING_SETTINGS, store: DEFAULT_STORE_SETTINGS };

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService, private features: FeaturesService) {}

  async get<T = any>(key: string): Promise<T> {
    const row = await this.prisma.setting.findUnique({ where: { key } });
    const def = (DEFAULTS[key] as Record<string, any>) ?? {};
    const stored = parseJson<Record<string, any>>(row?.value, {});
    const out: Record<string, any> = { ...def, ...stored };
    // one level deep merge so newly added nested defaults (e.g. layout.header.x) reach old databases
    for (const k of Object.keys(def)) {
      const d = def[k];
      if (d && typeof d === 'object' && !Array.isArray(d)) out[k] = { ...d, ...(stored[k] ?? {}) };
    }
    return out as T;
  }
  async set(key: string, value: Record<string, unknown>) {
    const merged = { ...(await this.get(key)), ...value };
    await this.prisma.setting.upsert({
      where: { key }, update: { value: JSON.stringify(merged) }, create: { key, value: JSON.stringify(merged) },
    });
    return merged;
  }
  theme() { return this.get<Theme>('theme'); }
  commerce() { return this.get<CommerceSettings>('commerce'); }
  store() { return this.get<StoreSettings>('store'); }
  bookings() { return this.get<BookingSettings>('bookings'); }
  animations() { return this.get<AnimationSettings>('animations'); }
  layout() { return this.get<LayoutSettings>('layout'); }
  /** What visitors and editors should act on: with "Multiple languages" off only the main language exists. */
  async effectiveSite(): Promise<SiteSettings> {
    const site = await this.site();
    return (await this.features.isOn('languages')) ? site : { ...site, languages: [site.defaultLanguage] };
  }
  site() { return this.get<SiteSettings>('site'); }
  logs() { return this.get<LogSettings>('logs'); }
}
