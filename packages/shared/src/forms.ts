/**
 * Form definitions and validation. The SAME validateSubmission() runs in the API (authoritative),
 * the website and the mobile app (for instant feedback). Never trust client-side validation alone.
 */
export const FORM_FIELD_TYPES = ['text', 'email', 'phone', 'number', 'textarea', 'select', 'radio', 'checkbox', 'date'] as const;
export type FormFieldType = (typeof FORM_FIELD_TYPES)[number];

export interface FormFieldDef {
  /** Storage key, e.g. "fullName". Letters, digits, underscore; starts with a letter; unique in the form. */
  name: string;
  label: string;
  type: FormFieldType;
  placeholder?: string;
  helpText?: string;
  required?: boolean;
  requiredMessage?: string;
  /** select / radio choices */
  options?: string[];
  /** select / radio: take the choices live from this master data type (key). Overrides `options`. */
  masterKey?: string;
  minLength?: number; maxLength?: number;
  min?: number; max?: number;
  /** Regular expression source (no slashes), applied to text-like fields */
  pattern?: string;
  patternMessage?: string;
  width?: 'full' | 'half';
}

export interface PublicForm {
  key: string; name: string; description?: string | null;
  submitLabel: string; successMessage: string; fields: FormFieldDef[];
}

export const FIELD_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,39}$/;
export const FORM_LIMITS = { text: 500, textarea: 5000 };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\-.\s\d]{6,20}$/;

export interface ValidationResult {
  ok: boolean;
  errors: Record<string, string>;
  /** Cleaned values for configured fields only (unknown keys are dropped, strings trimmed, numbers coerced). */
  values: Record<string, string | number | boolean>;
}

export function validateSubmission(fields: FormFieldDef[], data: Record<string, unknown> | null | undefined): ValidationResult {
  const errors: Record<string, string> = {};
  const values: ValidationResult['values'] = {};

  for (const f of fields) {
    const label = f.label || f.name;
    const raw = data?.[f.name];
    const required = f.requiredMessage || `${label} is required`;

    if (f.type === 'checkbox') {
      const on = raw === true || raw === 'true' || raw === 'on' || raw === 1;
      if (f.required && !on) errors[f.name] = required;
      values[f.name] = on;
      continue;
    }

    if (raw !== undefined && raw !== null && typeof raw !== 'string' && typeof raw !== 'number') {
      errors[f.name] = `${label} is invalid`;
      continue;
    }
    const str = raw == null ? '' : String(raw).trim();
    if (str === '') {
      if (f.required) errors[f.name] = required;
      continue;
    }

    const hardMax = f.type === 'textarea' ? FORM_LIMITS.textarea : FORM_LIMITS.text;
    if (str.length > hardMax) { errors[f.name] = `${label} must be at most ${hardMax} characters`; continue; }

    switch (f.type) {
      case 'number': {
        const n = Number(str);
        if (!Number.isFinite(n)) { errors[f.name] = `${label} must be a number`; break; }
        if (f.min != null && n < f.min) { errors[f.name] = `${label} must be at least ${f.min}`; break; }
        if (f.max != null && n > f.max) { errors[f.name] = `${label} must be at most ${f.max}`; break; }
        values[f.name] = n;
        break;
      }
      case 'select':
      case 'radio':
        if (!(f.options ?? []).includes(str)) errors[f.name] = `${label}: choose one of the options`;
        else values[f.name] = str;
        break;
      case 'date':
        if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || Number.isNaN(Date.parse(str))) errors[f.name] = `${label} must be a date (YYYY-MM-DD)`;
        else values[f.name] = str;
        break;
      default: { // text, email, phone, textarea
        if (f.type === 'email' && !EMAIL.test(str)) { errors[f.name] = `${label} must be a valid email`; break; }
        if (f.type === 'phone' && !PHONE.test(str)) { errors[f.name] = `${label} must be a valid phone number`; break; }
        if (f.minLength != null && str.length < f.minLength) { errors[f.name] = `${label} must be at least ${f.minLength} characters`; break; }
        if (f.maxLength != null && str.length > f.maxLength) { errors[f.name] = `${label} must be at most ${f.maxLength} characters`; break; }
        if (f.pattern) {
          let ok = true;
          try { ok = new RegExp(f.pattern).test(str); } catch { /* invalid pattern is rejected when the form is saved */ }
          if (!ok) { errors[f.name] = f.patternMessage || `${label} has an invalid format`; break; }
        }
        values[f.name] = str;
      }
    }
  }
  return { ok: Object.keys(errors).length === 0, errors, values };
}

/** Checks a form definition (used by the API on save). Returns a list of problems. */
export function checkFormFields(fields: FormFieldDef[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  fields.forEach((f, i) => {
    const at = `Field ${i + 1}${f?.label ? ` (${f.label})` : ''}`;
    if (!f || typeof f !== 'object') { problems.push(`${at}: invalid`); return; }
    if (!FIELD_NAME_RE.test(f.name ?? '')) problems.push(`${at}: key must start with a letter and use only letters, digits and _ (max 40)`);
    else if (seen.has(f.name)) problems.push(`${at}: duplicate key "${f.name}"`);
    seen.add(f.name);
    if (!f.label?.trim()) problems.push(`${at}: label is required`);
    if (!(FORM_FIELD_TYPES as readonly string[]).includes(f.type)) problems.push(`${at}: unknown type`);
    if (f.masterKey && !/^[a-z0-9-]+$/.test(f.masterKey)) problems.push(`${at}: invalid master data key`);
    if ((f.type === 'select' || f.type === 'radio') && !f.masterKey && !(f.options ?? []).filter(Boolean).length) problems.push(`${at}: add at least one option or pick a master data list`);
    if (f.pattern) { try { new RegExp(f.pattern); } catch { problems.push(`${at}: pattern is not a valid regular expression`); } }
    if (f.minLength != null && f.maxLength != null && f.minLength > f.maxLength) problems.push(`${at}: min length is greater than max length`);
    if (f.min != null && f.max != null && f.min > f.max) problems.push(`${at}: min is greater than max`);
  });
  return problems;
}
