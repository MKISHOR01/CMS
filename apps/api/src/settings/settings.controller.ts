import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Put, UseGuards } from '@nestjs/common';
import { PermissionKey, sanitizeAnimationSettings, sanitizeBookingSettings, sanitizeCommerce, sanitizeStoreSettings } from '@cms/shared';
import { CurrentUser, JwtAuthGuard, RolesGuard } from '../common/auth';
import { SettingsService } from './settings.service';
import { FeaturesService } from '../features/features.service';

/** Which tab owns each setting. Reading is open to every signed-in user (editors preview with the theme). */
/** 'super' = only a super admin may change it (it affects every page on every device). */
const OWNER: Record<string, PermissionKey | 'super'> = { theme: 'theme', layout: 'layout', site: 'settings', logs: 'settings', animations: 'super', commerce: 'super', bookings: 'super', store: 'super' };

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private settings: SettingsService, private features: FeaturesService) {}

  /** Effective site settings and feature switches for the dashboard (any signed-in user). */
  @Get('runtime')
  async runtime() { return { site: await this.settings.effectiveSite(), features: await this.features.flags(), animations: await this.settings.animations() }; }

  @Get(':key')
  get(@Param('key') key: string) { return this.settings.get(this.check(key)); }

  @Put(':key')
  async put(@Param('key') key: string, @Body() body: Record<string, unknown>, @CurrentUser() user: any) {
    const k = this.check(key);
    const owner = OWNER[k];
    if (owner === 'super' ? user.role !== 'super_admin' : !user.permissions?.includes(owner)) throw new ForbiddenException('You do not have access to this setting');
    if (k === 'animations') {
      const r = sanitizeAnimationSettings({ ...(await this.settings.animations()), ...body });
      if (r.errors.length) throw new BadRequestException(r.errors);
      return this.settings.set(k, r.value as any);
    }
    if (k === 'commerce') {
      const r = sanitizeCommerce({ ...(await this.settings.commerce()), ...body });
      if (r.errors.length) throw new BadRequestException(r.errors);
      return this.settings.set(k, r.value as any);
    }
    if (k === 'store') {
      const r = sanitizeStoreSettings({ ...(await this.settings.store()), ...body });
      if (r.errors.length) throw new BadRequestException(r.errors);
      return this.settings.set(k, r.value as any);
    }
    if (k === 'bookings') {
      const r = sanitizeBookingSettings({ ...(await this.settings.bookings()), ...body });
      if (r.errors.length) throw new BadRequestException(r.errors);
      return this.settings.set(k, r.value as any);
    }
    return this.settings.set(k, k === 'site' ? this.cleanSite(body) : body);
  }

  /** Languages must be short codes; the main language is always on and always first. */
  private cleanSite(body: Record<string, unknown>) {
    const out = { ...body };
    if (body.languages !== undefined || body.defaultLanguage !== undefined) {
      const def = String(body.defaultLanguage ?? 'en');
      if (!/^[a-z]{2,3}$/.test(def)) throw new BadRequestException('Main language must be a short code like en');
      const list = (Array.isArray(body.languages) ? body.languages : [def]).map(String);
      if (list.some((l) => !/^[a-z]{2,3}$/.test(l))) throw new BadRequestException('Languages must be short codes like en, hi, fr');
      out.defaultLanguage = def;
      out.languages = [def, ...Array.from(new Set(list)).filter((l) => l !== def)].slice(0, 12);
    }
    delete out.requireApproval; // moved to the Features screen
    return out;
  }

  private check(key: string) {
    if (!OWNER[key]) throw new BadRequestException(`Unknown setting. Allowed: ${Object.keys(OWNER).join(', ')}`);
    return key;
  }
}
