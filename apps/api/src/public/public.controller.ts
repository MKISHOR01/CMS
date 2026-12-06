import { Controller, Get, Header, NotFoundException, Param, Query } from '@nestjs/common';
import { PublicConfig, PublicScreen } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { FeaturesService } from '../features/features.service';
import { Feature } from '../features/feature.guard';
import { MasterService } from '../master/master.service';
import { parseJson } from '../common/json';
import { PublicScreenService } from './public-screen.service';

/** Unauthenticated, read-only API consumed by mobile/web clients. Only published content is exposed. */
@Controller('public')
export class PublicController {
  constructor(private prisma: PrismaService, private settings: SettingsService, private master: MasterService, private screens: PublicScreenService, private features: FeaturesService) {}

  @Get('config') @Header('Cache-Control', 'public, max-age=30')
  async config(@Query('lang') lang?: string): Promise<PublicConfig> {
    const { lang: l, site } = await this.screens.resolveLang(lang);
    const features = await this.features.flags();
    const rows = await this.prisma.screen.findMany({
      where: { showInNav: true, publishedVersion: { not: null } }, orderBy: { navOrder: 'asc' },
    });
    const tr = l !== site.defaultLanguage;
    return {
      theme: await this.settings.theme(), site, features, animations: await this.settings.animations(), layout: await this.settings.layout(),
      screens: rows.map((s) => ({ key: s.key, name: (tr && parseJson<any>(s.translations, {})[l]?.name) || s.name, icon: s.navIcon })),
    };
  }

  @Get('screens/:key') @Header('Cache-Control', 'public, max-age=15')
  async screen(@Param('key') key: string, @Query('lang') lang?: string): Promise<PublicScreen> {
    const s = await this.prisma.screen.findUnique({ where: { key } });
    if (!s || s.publishedVersion == null) throw new NotFoundException('Screen not published');
    const v = await this.prisma.screenVersion.findUnique({ where: { screenId_version: { screenId: s.id, version: s.publishedVersion } } });
    return this.screens.render(parseJson<any>(v?.snapshot, { screen: {}, widgets: [] }), s.key, v!.version, lang);
  }

  /** The current DRAFT behind an unguessable, expiring link. Never cached. */
  @Get('preview/:token') @Feature('previewLinks') @Header('Cache-Control', 'no-store')
  async preview(@Param('token') token: string, @Query('lang') lang?: string): Promise<PublicScreen> {
    const t = await this.prisma.previewToken.findUnique({ where: { token } });
    if (!t || t.expiresAt < new Date()) throw new NotFoundException('This preview link is invalid or has expired');
    const screen = await this.screens.renderDraft(t.screenId, lang);
    if (!screen) throw new NotFoundException('Not found');
    return screen;
  }

  /** Master lists the super admin marked as public. Active records only. */
  @Get('master/:key') @Feature('masterData') @Header('Cache-Control', 'public, max-age=30')
  async masterList(@Param('key') key: string) {
    const t = await this.prisma.masterType.findUnique({ where: { key } });
    if (!t || !t.isPublic) throw new NotFoundException('Not found');
    const items = (await this.master.rows(key)).map(({ id, ...rest }) => rest);
    return { key: t.key, name: t.name, fields: parseJson(t.fields, []), items };
  }
}
