import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { RESERVED_SCREEN_KEYS, WIDGET_TYPES, sanitizeContentProps, sanitizeTranslations } from '@cms/shared';
import { CurrentUser, JwtAuthGuard, Perm, Roles, RolesGuard } from '../common/auth';
import { ScreensService } from './screens.service';
import { ApprovalsService } from './approvals.service';
import { SettingsService } from '../settings/settings.service';
import { Feature } from '../features/feature.guard';
import { IntegrationsService } from '../integrations/integrations.service';
import { toJson } from '../common/json';

class CreateScreenDto {
  @Matches(/^[a-z0-9-]+$/, { message: 'key must be lowercase letters, digits or dashes' }) key: string;
  @IsString() name: string;
  @IsOptional() @IsString() title?: string;
}
class UpdateScreenDto {
  @IsOptional() @IsString() name?: string; @IsOptional() @IsString() title?: string;
  @IsOptional() @IsString() background?: string; @IsOptional() @IsBoolean() showInNav?: boolean;
  @IsOptional() @IsString() navIcon?: string; @IsOptional() @IsInt() navOrder?: number;
  /** { lang: { name, title } } for enabled languages */
  @IsOptional() @IsObject() translations?: Record<string, { name?: string; title?: string }>;
}
class NoteDto { @IsOptional() @IsString() @MaxLength(500) note?: string; }
class PreviewDto { @IsOptional() @IsInt() @Min(1) @Max(336) hours?: number; }
class AddWidgetDto {
  @IsIn(WIDGET_TYPES as unknown as string[]) type: any; @IsOptional() @IsString() name?: string;
}
class UpdateWidgetDto {
  @IsOptional() @IsString() name?: string; @IsOptional() @IsBoolean() visible?: boolean;
  @IsOptional() @IsObject() props?: any; @IsOptional() @IsObject() style?: any; @IsOptional() @IsObject() responsive?: any;
  @IsOptional() @IsString() dataSourceId?: string | null;
  /** ISO time. null clears it. The widget shows from startAt until endAt. */
  @IsOptional() @IsDateString() startAt?: string | null;
  @IsOptional() @IsDateString() endAt?: string | null;
  @IsOptional() @IsObject() translations?: Record<string, any>;
}
class ReorderDto { @IsArray() @IsString({ each: true }) ids: string[]; }

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Perm('screens')
export class ScreensController {
  constructor(private s: ScreensService, private approvals: ApprovalsService, private settings: SettingsService, private integrations: IntegrationsService) {}

  @Get('screens') @Perm() list() { return this.s.list(); }
  @Get('screens/:id') @Perm('screens', 'content') get(@Param('id') id: string) { return this.s.get(id); }

  @Post('screens') @Roles('admin')
  create(@Body() b: CreateScreenDto) {
    if (RESERVED_SCREEN_KEYS.includes(b.key)) throw new BadRequestException(`"${b.key}" is used by the website itself, please choose another key`);
    return this.s.create(b);
  }
  @Patch('screens/:id') @Roles('admin')
  async update(@Param('id') id: string, @Body() b: UpdateScreenDto) {
    const { translations, ...rest } = b;
    const data: any = { ...rest };
    if (translations) {
      const langs = (await this.settings.site()).languages;
      const clean: Record<string, { name?: string; title?: string }> = {};
      for (const [l, v] of Object.entries(translations)) {
        if (!langs.includes(l)) throw new BadRequestException(`"${l}" is not an enabled language`);
        clean[l] = { name: String(v?.name ?? '').slice(0, 200), title: String(v?.title ?? '').slice(0, 200) };
      }
      data.translations = toJson(clean);
    }
    return this.s.update(id, data);
  }
  @Delete('screens/:id') @Roles('super_admin') remove(@Param('id') id: string) { return this.s.remove(id); }

  @Post('screens/:id/publish') @Perm('screens', 'content') @Roles('admin', 'editor')
  async publish(@Param('id') id: string, @CurrentUser() u: any) {
    await this.approvals.ensureCanPublishDirectly(u);
    return this.s.publish(id, u.email);
  }

  /** With "require approval" on, people who cannot publish ask a reviewer instead. */
  @Post('screens/:id/publish-request') @Feature('approvals') @Perm('screens', 'content') @Roles('admin', 'editor')
  request(@Param('id') id: string, @Body() b: NoteDto, @CurrentUser() u: any) { return this.approvals.request(id, u, b.note); }
  @Get('screens/:id/publish-requests') @Perm('screens', 'content', 'approvals')
  requests(@Param('id') id: string) { return this.approvals.forScreen(id); }

  /** Private link to the unpublished draft (web). Expires; can be revoked. */
  @Post('screens/:id/preview-link') @Feature('previewLinks') @Perm('screens', 'content') @Roles('admin', 'editor')
  async previewLink(@Param('id') id: string, @Body() b: PreviewDto, @CurrentUser() u: any) {
    const { token, expiresAt } = await this.s.createPreviewLink(id, b.hours ?? 48, u.email);
    return { url: `${await this.integrations.url('webUrl')}/preview/${token}`, expiresAt };
  }
  @Delete('screens/:id/preview-links') @Feature('previewLinks') @Perm('screens', 'content') @Roles('admin', 'editor')
  revokePreview(@Param('id') id: string) { return this.s.revokePreviewLinks(id); }
  @Post('screens/:id/unpublish') @Roles('admin') unpublish(@Param('id') id: string) { return this.s.unpublish(id); }
  @Get('screens/:id/versions') @Perm('screens', 'content') versions(@Param('id') id: string) { return this.s.versions(id); }
  @Post('screens/:id/rollback/:version') @Roles('admin')
  rollback(@Param('id') id: string, @Param('version', ParseIntPipe) v: number) { return this.s.rollback(id, v); }

  @Post('screens/:id/widgets') @Roles('admin') add(@Param('id') id: string, @Body() b: AddWidgetDto) { return this.s.addWidget(id, b.type, b.name); }
  @Put('screens/:id/widgets/reorder') @Roles('admin') reorder(@Param('id') id: string, @Body() b: ReorderDto) { return this.s.reorder(id, b.ids); }

  /**
   * Full editors (screens tab) may change everything. Users with only the Page content tab may change
   * content fields and show/hide, nothing else: other keys are ignored and props are validated.
   */
  @Patch('widgets/:id') @Perm('screens', 'content') @Roles('admin', 'editor')
  async updateWidget(@Param('id') id: string, @Body() b: UpdateWidgetDto, @CurrentUser() user: any) {
    if (user.permissions?.includes('screens')) {
      if (b.translations !== undefined) {
        const r = sanitizeTranslations(await this.s.widgetType(id), b.translations, (await this.settings.site()).languages);
        if (r.errors.length) throw new BadRequestException(r.errors);
        return this.s.updateWidget(id, { ...b, translations: r.value });
      }
      return this.s.updateWidget(id, b);
    }
    let props: Record<string, unknown> | undefined;
    if (b.props !== undefined) {
      const type = await this.s.widgetType(id);
      const r = sanitizeContentProps(type, b.props);
      if (r.errors.length) throw new BadRequestException(r.errors);
      props = r.props;
    }
    let translations: Record<string, unknown> | undefined;
    if (b.translations !== undefined) {
      const type = await this.s.widgetType(id);
      const r = sanitizeTranslations(type, b.translations, (await this.settings.site()).languages);
      if (r.errors.length) throw new BadRequestException(r.errors);
      translations = r.value;
    }
    return this.s.updateWidgetContent(id, { props, visible: b.visible, startAt: b.startAt, endAt: b.endAt, translations });
  }
  @Post('widgets/:id/duplicate') @Roles('admin') dup(@Param('id') id: string) { return this.s.duplicateWidget(id); }
  @Delete('widgets/:id') @Roles('admin') removeWidget(@Param('id') id: string) { return this.s.removeWidget(id); }
}
