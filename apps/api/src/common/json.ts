import { WidgetDto } from '@cms/shared';

export const parseJson = <T>(s: string | null | undefined, fallback: T): T => {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
};
export const toJson = (v: unknown) => JSON.stringify(v ?? {});

export const widgetToDto = (w: any): WidgetDto => ({
  id: w.id, screenId: w.screenId, type: w.type, name: w.name, order: w.order, visible: w.visible,
  props: parseJson(w.props, {}), style: parseJson(w.style, {}), responsive: parseJson(w.responsive, {}),
  dataSourceId: w.dataSourceId,
  startAt: w.startAt ? new Date(w.startAt).toISOString() : null,
  endAt: w.endAt ? new Date(w.endAt).toISOString() : null,
  translations: parseJson(w.translations, {}),
});

/** The frozen shape stored in ScreenVersion / PublishRequest. `widgets` is what visitors get; `editor` restores the draft. */
export function buildSnapshot(screen: { key: string; name: string; title: string; background: string | null; translations?: string | null }, widgets: WidgetDto[]) {
  return {
    screen: { key: screen.key, name: screen.name, title: screen.title, background: screen.background, translations: parseJson(screen.translations, {}) },
    widgets: widgets.filter((w) => w.visible).map((w) => ({
      id: w.id, type: w.type, name: w.name, props: w.props, style: w.style, responsive: w.responsive, dataSourceId: w.dataSourceId,
      startAt: w.startAt, endAt: w.endAt, translations: w.translations,
    })),
    editor: widgets,
  };
}
