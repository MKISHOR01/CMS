/**
 * "Page content" editing: what a non-technical user may change on a widget.
 * Only the widget's own content fields (text, images, slides, button labels, links). Never styles,
 * responsive rules, data sources, form bindings or structure. The API enforces this with sanitizeContentProps().
 */
import { FieldDef, WIDGET_CATALOG, WidgetType } from './index';

/** Technical data-mapping fields stay hidden from content editors. */
export const CONTENT_HIDDEN_FIELDS = ['titleKey', 'subtitleKey', 'imageKey'];

export function contentFields(type: WidgetType | string): FieldDef[] {
  const entry = (WIDGET_CATALOG as Record<string, { fields: FieldDef[] }>)[type];
  return entry ? entry.fields.filter((f) => !CONTENT_HIDDEN_FIELDS.includes(f.name) && f.type !== 'form' && f.type !== 'model') : [];
}

const MAX_TEXT = 5000;
const MAX_ITEMS = 50;
const IMAGE_OK = /^(https?:\/\/|\/)\S*$/i;
const COLOR_OK = /^#[0-9a-f]{3,8}$/i;

function clean(f: FieldDef, v: unknown, path: string, errors: string[]): { ok: boolean; value?: unknown } {
  const bad = (msg: string) => { errors.push(`${path}: ${msg}`); return { ok: false }; };
  switch (f.type) {
    case 'text': case 'textarea':
      if (typeof v !== 'string') return bad('must be text');
      return v.length > MAX_TEXT ? bad(`is too long (max ${MAX_TEXT})`) : { ok: true, value: v };
    case 'image':
      if (typeof v !== 'string') return bad('must be an image link');
      return v === '' || (IMAGE_OK.test(v) && v.length <= 2000) ? { ok: true, value: v } : bad('must be an http(s) link or an uploaded image');
    case 'color':
      return typeof v === 'string' && (v === '' || COLOR_OK.test(v)) ? { ok: true, value: v } : bad('must be a color like #aabbcc');
    case 'number':
      return typeof v === 'number' && Number.isFinite(v) ? { ok: true, value: v } : bad('must be a number');
    case 'boolean':
      return typeof v === 'boolean' ? { ok: true, value: v } : bad('must be on or off');
    case 'select':
      return typeof v === 'string' && (f.options ?? []).includes(v) ? { ok: true, value: v } : bad(`must be one of ${(f.options ?? []).join(', ')}`);
    case 'list': {
      if (!Array.isArray(v)) return bad('must be a list');
      if (v.length > MAX_ITEMS) return bad(`has too many entries (max ${MAX_ITEMS})`);
      const items: Record<string, unknown>[] = [];
      v.forEach((it, i) => {
        if (!it || typeof it !== 'object' || Array.isArray(it)) { errors.push(`${path} #${i + 1}: invalid`); return; }
        const out: Record<string, unknown> = {};
        for (const sub of f.itemFields ?? []) {
          const sv = (it as Record<string, unknown>)[sub.name];
          if (sv === undefined || sv === null) continue;
          const r = clean(sub, sv, `${path} #${i + 1} ${sub.label}`, errors);
          if (r.ok) out[sub.name] = r.value;
        }
        items.push(out);
      });
      return { ok: true, value: items };
    }
    default: return bad('is not editable here');
  }
}

/** Keeps only editable content fields, with validated values. Unknown keys are dropped silently. */
export function sanitizeContentProps(type: WidgetType | string, input: unknown): { props: Record<string, unknown>; errors: string[] } {
  const errors: string[] = [];
  const props: Record<string, unknown> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { props, errors: ['props must be an object'] };
  for (const f of contentFields(type)) {
    const v = (input as Record<string, unknown>)[f.name];
    if (v === undefined || v === null) continue;
    const r = clean(f, v, f.label, errors);
    if (r.ok) props[f.name] = r.value;
  }
  return { props, errors };
}

/**
 * Per-language overrides of a widget's content fields: { hi: { title: '…' } }.
 * Blank values mean "use the default language". Only configured languages are accepted.
 */
export function sanitizeTranslations(type: WidgetType | string, input: unknown, allowedLanguages: string[]): { value: Record<string, Record<string, unknown>>; errors: string[] } {
  const errors: string[] = [];
  const value: Record<string, Record<string, unknown>> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { value, errors: ['translations must be an object'] };
  for (const [lang, props] of Object.entries(input as Record<string, unknown>)) {
    if (!allowedLanguages.includes(lang)) { errors.push(`"${lang}" is not an enabled language`); continue; }
    const r = sanitizeContentProps(type, props);
    errors.push(...r.errors.map((e) => `${lang}: ${e}`));
    value[lang] = r.props;
  }
  return { value, errors };
}

/** True when `now` is inside the optional [startAt, endAt) window. */
export function inSchedule(startAt?: string | Date | null, endAt?: string | Date | null, now: Date = new Date()): boolean {
  const t = now.getTime();
  if (startAt && new Date(startAt).getTime() > t) return false;
  if (endAt && new Date(endAt).getTime() <= t) return false;
  return true;
}

/** Applies a language's overrides to default props. Blank overrides fall back to the default. */
export function applyTranslation(props: Record<string, any>, override?: Record<string, any> | null): Record<string, any> {
  if (!override) return props;
  const out = { ...props };
  for (const [k, v] of Object.entries(override)) {
    if (v === '' || v == null || (Array.isArray(v) && v.length === 0)) continue;
    out[k] = v;
  }
  return out;
}
