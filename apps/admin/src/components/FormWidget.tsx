'use client';
import { CSSProperties, useEffect, useState } from 'react';
import { FormFieldDef, PublicForm, Theme, validateSubmission } from '@cms/shared';
import { API } from '@/lib/api';

type Values = Record<string, any>;

interface FieldsProps {
  fields: FormFieldDef[];
  values: Values;
  errors: Record<string, string>;
  onChange: (name: string, value: any) => void;
  disabled?: boolean;
  /** 'admin' uses the dashboard look; 'site' uses the theme. */
  variant: 'admin' | 'site';
  theme?: Theme;
  /** Loads choices for fields bound to a master list when the definition has none (admin and editor preview). */
  loadOptions?: (masterKey: string) => Promise<string[]>;
}

/** Renders form inputs from field definitions. Used by the website form widget, the form preview and the master record editor. */
export function DynamicFields({ fields, values, errors, onChange, disabled, variant, theme, loadOptions }: FieldsProps) {
  const site = variant === 'site' && theme;
  const input: CSSProperties | undefined = site
    ? { width: '100%', padding: '9px 12px', borderRadius: theme!.radius / 1.5, border: '1px solid #0003', background: theme!.surface, color: theme!.text, font: 'inherit' }
    : undefined;
  const cls = site ? undefined : 'input';
  const label = (f: FormFieldDef) => (
    <label htmlFor={`f-${f.name}`} className={site ? undefined : 'label'} style={site ? { display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4, color: theme!.text } : undefined}>
      {f.label}{f.required && <span style={{ color: '#dc2626' }}> *</span>}
    </label>
  );

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14 }}>
      {fields.map((f) => {
        const err = errors[f.name];
        const v = values[f.name];
        return (
          <div key={f.name} style={{ gridColumn: f.width === 'half' ? 'span 1' : 'span 2' }} className={f.width === 'half' ? 'fw-half' : undefined}>
            {f.type !== 'checkbox' && label(f)}
            {f.type === 'textarea' ? (
              <textarea id={`f-${f.name}`} className={cls} style={input} rows={4} disabled={disabled} placeholder={f.placeholder} value={v ?? ''} onChange={(e) => onChange(f.name, e.target.value)} />
            ) : f.type === 'select' ? (
              <Choice f={f} value={v} disabled={disabled} onChange={onChange} as="select" cls={cls} style={input} loadOptions={loadOptions} theme={theme} />
            ) : f.type === 'radio' ? (
              <Choice f={f} value={v} disabled={disabled} onChange={onChange} as="radio" cls={cls} style={input} loadOptions={loadOptions} theme={theme} />
            ) : f.type === 'checkbox' ? (
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', color: site ? theme!.text : undefined, fontSize: 14 }}>
                <input type="checkbox" disabled={disabled} checked={!!v} onChange={(e) => onChange(f.name, e.target.checked)} />
                <span>{f.label}{f.required && <span style={{ color: '#dc2626' }}> *</span>}</span>
              </label>
            ) : (
              <input
                id={`f-${f.name}`} className={cls} style={input} disabled={disabled} placeholder={f.placeholder} value={v ?? ''}
                type={f.type === 'email' ? 'email' : f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'phone' ? 'tel' : 'text'}
                maxLength={f.type === 'number' || f.type === 'date' ? undefined : f.maxLength}
                onChange={(e) => onChange(f.name, e.target.value)}
              />
            )}
            {f.helpText && !err && <p style={{ margin: '4px 0 0', fontSize: 12, color: site ? theme!.mutedText : '#94a3b8' }}>{f.helpText}</p>}
            {err && <p role="alert" style={{ margin: '4px 0 0', fontSize: 12, color: '#dc2626' }}>{err}</p>}
          </div>
        );
      })}
    </div>
  );
}

function Choice({ f, value, onChange, disabled, as, cls, style, loadOptions, theme }: {
  f: FormFieldDef; value: any; onChange: (n: string, v: any) => void; disabled?: boolean; as: 'select' | 'radio';
  cls?: string; style?: CSSProperties; loadOptions?: (k: string) => Promise<string[]>; theme?: Theme;
}) {
  const [opts, setOpts] = useState<string[]>(f.options ?? []);
  useEffect(() => {
    if (f.options?.length) setOpts(f.options);
    else if (f.masterKey && loadOptions) loadOptions(f.masterKey).then(setOpts).catch(() => setOpts([]));
  }, [f.options, f.masterKey, loadOptions]);
  if (as === 'select') {
    return (
      <select id={`f-${f.name}`} className={cls} style={style} disabled={disabled} value={value ?? ''} onChange={(e) => onChange(f.name, e.target.value)}>
        <option value="">{f.placeholder || 'Select…'}</option>
        {opts.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
      {opts.map((o) => (
        <label key={o} style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 14, color: theme?.text }}>
          <input type="radio" name={`f-${f.name}`} disabled={disabled} checked={value === o} onChange={() => onChange(f.name, o)} />{o}
        </label>
      ))}
    </div>
  );
}

interface Props {
  form?: PublicForm | null;
  heading?: string;
  description?: string;
  theme: Theme;
  /** Editor preview: shows the real form but never submits. */
  preview?: boolean;
  loadOptions?: (masterKey: string) => Promise<string[]>;
}

/** The public form widget. Validates in the browser with the shared validator, the API validates again. */
export default function FormWidget({ form, heading, description, theme, preview, loadOptions }: Props) {
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [message, setMessage] = useState('');
  const [hp, setHp] = useState('');

  if (!form) return <div style={{ padding: 16, background: '#e2e8f0', color: '#64748b', borderRadius: theme.radius }}>Select a form for this widget</div>;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview || !form) return;
    const r = validateSubmission(form.fields, values);
    setErrors(r.errors);
    if (!r.ok) return;
    setState('sending'); setMessage('');
    try {
      const res = await fetch(`${API}/public/forms/${encodeURIComponent(form.key)}/submit`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...values, _hp: hp }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) { setState('done'); setMessage(body.message || form.successMessage); setValues({}); return; }
      if (body.errors) setErrors(body.errors);
      setMessage(res.status === 429 ? 'Too many attempts. Please wait a minute and try again.' : body.errors ? '' : 'Could not send the form. Please try again.');
    } catch { setMessage('Network error. Please try again.'); }
    setState('idle');
  }

  const card: CSSProperties = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 20, color: theme.text };
  if (state === 'done') return <div style={card} role="status"><b>{message}</b></div>;

  return (
    <form onSubmit={submit} noValidate style={card}>
      {(heading || form.name) && <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700 }}>{heading || form.name}</h2>}
      {(description || form.description) && <p style={{ margin: '6px 0 0', color: theme.mutedText, whiteSpace: 'pre-wrap' }}>{description || form.description}</p>}
      <div style={{ marginTop: 16 }}>
        <DynamicFields
          variant="site" theme={theme} fields={form.fields} values={values} errors={errors} disabled={state === 'sending'} loadOptions={loadOptions}
          onChange={(n, v) => { setValues((x) => ({ ...x, [n]: v })); if (errors[n]) setErrors((x) => ({ ...x, [n]: '' })); }}
        />
      </div>
      {/* honeypot: hidden from people, bots fill it */}
      <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={hp} onChange={(e) => setHp(e.target.value)} style={{ position: 'absolute', left: -9999, height: 0, width: 0, opacity: 0 }} />
      {message && <p role="alert" style={{ color: '#dc2626', fontSize: 14 }}>{message}</p>}
      <button type="submit" disabled={state === 'sending' || preview}
        style={{ marginTop: 16, background: theme.primary, color: '#fff', border: 0, padding: '10px 20px', borderRadius: theme.radius, fontWeight: 600, cursor: preview ? 'not-allowed' : 'pointer', opacity: state === 'sending' ? 0.6 : 1 }}>
        {state === 'sending' ? 'Sending…' : form.submitLabel}
      </button>
      {preview && <span style={{ marginLeft: 10, fontSize: 12, color: theme.mutedText }}>Preview only: nothing is sent</span>}
    </form>
  );
}
