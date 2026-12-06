import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Put, UseGuards } from '@nestjs/common';
import { PermissionKey } from '@cms/shared';
import { CurrentUser, JwtAuthGuard, RolesGuard } from '../common/auth';
import { SettingsService } from './settings.service';

/** Which tab owns each setting. Reading is open to every signed-in user (editors preview with the theme). */
const OWNER: Record<string, PermissionKey> = { theme: 'theme', layout: 'layout', site: 'settings', logs: 'settings' };

@Controller('settings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SettingsController {
  constructor(private settings: SettingsService) {}

  @Get(':key')
  get(@Param('key') key: string) { return this.settings.get(this.check(key)); }

  @Put(':key')
  put(@Param('key') key: string, @Body() body: Record<string, unknown>, @CurrentUser() user: any) {
    const k = this.check(key);
    if (!user.permissions?.includes(OWNER[k])) throw new ForbiddenException('You do not have access to this setting');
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
    if (body.requireApproval !== undefined) out.requireApproval = body.requireApproval === true;
    return out;
  }

  private check(key: string) {
    if (!OWNER[key]) throw new BadRequestException(`Unknown setting. Allowed: ${Object.keys(OWNER).join(', ')}`);
    return key;
  }
}
