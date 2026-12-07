/**
 * Custom data: collections a super admin defines (courses, listings, products, events ...).
 * The same sanitize/validate functions run in the API (authoritative) and in the dashboard (instant feedback).
 */
export const RECORD_FIELD_TYPES = ['text', 'textarea', 'number', 'boolean', 'select', 'date', 'email', 'url', 'image'] as const;
export type RecordFieldType = (typeof RECORD_FIELD_TYPES)[number];
export interface RecordFieldDef {
  /** Storage key: letters, digits, underscore; starts with a letter. */
  name: string; label: string; type: RecordFieldType;
  required?: boolean; options?: string[];
  min?: number; max?: number; maxLength?: number;
  help?: string;
}
export interface DataModelDef {
  key: string; name: string; pluralName: string; description?: string | null;
  fields: RecordFieldDef[];
  /** Field shown as the card title and used for the page address (slug). Must be a text field. */
  titleField: string; subtitleField?: string | null; imageField?: string | null;
  /** Visitors can read published records at /d/<key>. Off = dashboard only. */
  publicRead: boolean; enabled: boolean;
}
export const MAX_MODEL_FIELDS = 40;
const NAME_RE = /^[a-z][a-zA-Z0-9_]{0,39}$/;
export const MODEL_KEY_RE = /^[a-z][a-z0-9-]{0,39}$/;
const RESERVED_NAMES = ['id', 'slug', 'status', 'createdAt', 'updatedAt', 'constructor', 'prototype', '__proto__'];

export const slugify = (s: string) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

/** Checks and cleans a model definition coming from the dashboard. Returns every problem, not just the first. */
export function sanitizeModelDef(input: any): { value: Omit<DataModelDef, 'key' | 'enabled'> | null; errors: string[] } {
  const errors: string[] = [];
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const name = str(input?.name, 80); const pluralName = str(input?.pluralName, 80) || (name ? `${name}s` : '');
  if (!name) errors.push('Give the collection a name');
  const raw = Array.isArray(input?.fields) ? input.fields : [];
  if (raw.length === 0) errors.push('Add at least one field');
  if (raw.length > MAX_MODEL_FIELDS) errors.push(`At most ${MAX_MODEL_FIELDS} fields`);
  const seen = new Set<string>(); const fields: RecordFieldDef[] = [];
  for (const f of raw.slice(0, MAX_MODEL_FIELDS)) {
    const fname = str(f?.name, 40);
    if (!NAME_RE.test(fname) || RESERVED_NAMES.includes(fname)) { errors.push(`"${fname}" is not a valid field name (start with a lowercase letter; letters, digits and _ only)`); continue; }
    if (seen.has(fname)) { errors.push(`Field name "${fname}" is used twice`); continue; }
    seen.add(fname);
    const type = RECORD_FIELD_TYPES.includes(f?.type) ? (f.type as RecordFieldType) : null;
    if (!type) { errors.push(`Field "${fname}" has an unknown type`); continue; }
    const def: RecordFieldDef = { name: fname, label: str(f?.label, 80) || fname, type };
    if (f.required) def.required = true;
    if (f.help) def.help = str(f.help, 200);
    if (type === 'select') {
      const opts = Array.isArray(f.options) ? [...new Set<string>(f.options.map((o: unknown) => str(o, 80)).filter(Boolean))].slice(0, 100) : [];
      if (!opts.length) { errors.push(`Field "${fname}" needs at least one choice`); continue; }
      def.options = opts;
    }
    for (const k of ['min', 'max', 'maxLength'] as const) if (Number.isFinite(Number(f[k])) && f[k] !== '' && f[k] !== null && f[k] !== undefined) def[k] = Number(f[k]);
    fields.push(def);
  }
  const titleField = str(input?.titleField, 40);
  const tf = fields.find((f) => f.name === titleField);
  if (!tf) errors.push('Choose which field is the title');
  else if (tf.type !== 'text') errors.push('The title field must be a short text field');
  const pick = (v: unknown, types: RecordFieldType[], label: string) => {
    const n = str(v, 40); if (!n) return null;
    const f = fields.find((x) => x.name === n);
    if (!f || !types.includes(f.type)) { errors.push(`${label} must be one of your ${types.join(' / ')} fields`); return null; }
    return n;
  };
  const subtitleField = pick(input?.subtitleField, ['text', 'select', 'number', 'date'], 'The subtitle');
  const imageField = pick(input?.imageField, ['image'], 'The picture');
  if (errors.length) return { value: null, errors };
  return { value: { name, pluralName, description: str(input?.description, 500) || null, fields, titleField, subtitleField, imageField, publicRead: input?.publicRead !== false }, errors };
}

const isHttp = (v: string) => /^(https?:\/\/|\/)\S+$/i.test(v);
/** Validates one record's data against the model's fields. Unknown keys are dropped. Returns cleaned data or per-field errors. */
export function validateRecord(fields: RecordFieldDef[], data: Record<string, unknown>): { value: Record<string, string | number | boolean | null>; errors: Record<string, string> } {
  const value: Record<string, string | number | boolean | null> = {}; const errors: Record<string, string> = {};
  for (const f of fields) {
    const raw = data?.[f.name];
    const empty = raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '');
    if (f.type === 'boolean') { value[f.name] = raw === true || raw === 'true'; continue; }
    if (empty) { if (f.required) errors[f.name] = `${f.label} is required`; value[f.name] = null; continue; }
    if (f.type === 'number') {
      const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, ''));
      if (!Number.isFinite(n)) { errors[f.name] = `${f.label} must be a number`; continue; }
      if (f.min !== undefined && n < f.min) { errors[f.name] = `${f.label} must be at least ${f.min}`; continue; }
      if (f.max !== undefined && n > f.max) { errors[f.name] = `${f.label} must be at most ${f.max}`; continue; }
      value[f.name] = n; continue;
    }
    if (typeof raw !== 'string') { errors[f.name] = `${f.label} must be text`; continue; }
    const s = raw.trim();
    const limit = f.maxLength ?? (f.type === 'textarea' ? 20000 : 500);
    if (s.length > limit) { errors[f.name] = `${f.label} must be at most ${limit} characters`; continue; }
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) { errors[f.name] = `${f.label} must be an email address`; continue; }
    if ((f.type === 'url' || f.type === 'image') && !isHttp(s)) { errors[f.name] = `${f.label} must be a web address`; continue; }
    if (f.type === 'select' && !f.options?.includes(s)) { errors[f.name] = `Choose one of the listed options for ${f.label}`; continue; }
    if (f.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)))) { errors[f.name] = `${f.label} must be a date (YYYY-MM-DD)`; continue; }
    value[f.name] = s;
  }
  return { value, errors };
}

/** What visitors receive for one record. */
export interface PublicRecord { id: string; slug: string; title: string; subtitle: string | null; image: string | null; data: Record<string, string | number | boolean | null> }
