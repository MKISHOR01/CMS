import { Injectable } from '@nestjs/common';
import { FormFieldDef, PublicScreen, WIDGET_FEATURE, PublicWidget, applyTranslation, inSchedule } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { FeaturesService } from '../features/features.service';
import { DataSourcesService } from '../datasources/datasources.service';
import { MasterService } from '../master/master.service';
import { WidgetProviders } from '../platform/widget-providers';
import { buildSnapshot, parseJson, widgetToDto } from '../common/json';

/** Turns a stored snapshot (or the current draft) into what visitors receive. */
@Injectable()
export class PublicScreenService {
  constructor(private prisma: PrismaService, private settings: SettingsService, private ds: DataSourcesService, private master: MasterService, private features: FeaturesService, private providers: WidgetProviders) {}

  /** Requested language if it is enabled, otherwise the default. */
  async resolveLang(requested?: string) {
    const site = await this.settings.effectiveSite();
    return { lang: requested && site.languages.includes(requested) ? requested : site.defaultLanguage, site };
  }

  async render(snap: any, key: string, version: number, requestedLang?: string, now = new Date()): Promise<PublicScreen> {
    const { lang, site } = await this.resolveLang(requestedLang);
    const flags = await this.features.flags();
    const tr = lang !== site.defaultLanguage;
    const st = tr ? snap.screen.translations?.[lang] : undefined;

    const widgets: PublicWidget[] = (
      await Promise.all(
        (snap.widgets as any[])
          .filter((w) => !flags.scheduling || inSchedule(w.startAt, w.endAt, now))
          .map(async (w): Promise<PublicWidget | null> => {
            const props = tr ? applyTranslation(w.props, w.translations?.[lang]) : { ...w.props };
            if (w.dataSourceId && flags.dataSources) {
              const rows = await this.ds.fetchItems(w.dataSourceId);
              if (rows.length) {
                props.items = rows.map((r) => ({
                  title: r[props.titleKey || 'title'], subtitle: r[props.subtitleKey || 'subtitle'],
                  image: r[props.imageKey || 'image'], actionType: 'none',
                }));
              }
            }
            // widgets owned by a module: dropped while the module is off, filled by the module otherwise
            const owner = WIDGET_FEATURE[w.type];
            if (owner) {
              if (!flags[owner]) return null;
              const items = await this.providers.resolve(w.type, props);
              if (items === null) return null;
              props.items = items;
            }
            if (w.type === 'form') {
              if (!flags.forms) return null;
              // forms are live (not versioned with the screen). A disabled or missing form leaves the widget out.
              const form = props.formKey ? await this.prisma.form.findUnique({ where: { key: props.formKey } }) : null;
              if (!form?.enabled) return null;
              props.form = { key: form.key, name: form.name, description: form.description, submitLabel: form.submitLabel, successMessage: form.successMessage, fields: await this.master.resolveFields(parseJson<FormFieldDef[]>(form.fields, [])) };
            }
            return { id: w.id, type: w.type, props, style: w.style, responsive: w.responsive };
          }),
      )
    ).filter((w): w is PublicWidget => w !== null);

    const name = st?.name || snap.screen.name;
    return { key, name, title: st?.title || (tr ? name : snap.screen.title) || name, version, background: snap.screen.background, widgets };
  }

  /** The unpublished draft in the same shape, for preview links. */
  async renderDraft(screenId: string, lang?: string): Promise<PublicScreen | null> {
    const s = await this.prisma.screen.findUnique({ where: { id: screenId }, include: { widgets: { orderBy: { order: 'asc' } } } });
    if (!s) return null;
    return this.render(buildSnapshot(s, s.widgets.map(widgetToDto)), s.key, 0, lang);
  }
}
