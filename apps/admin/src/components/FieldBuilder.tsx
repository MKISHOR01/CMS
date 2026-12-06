'use client';
import { useEffect, useState } from 'react';
import { FORM_FIELD_TYPES, FormFieldDef, FormFieldType } from '@cms/shared';
import { api } from '@/lib/api';

const TYPE_LABEL: Record<FormFieldType, string> = {
  text: 'Text', email: 'Email', phone: 'Phone', number: 'Number', textarea: 'Long text',
  select: 'Dropdown', radio: 'Radio buttons', checkbox: 'Checkbox', date: 'Date',
};
const slug = (s: string) => {
  const w = s.replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  const k = w.map((x, i) => (i === 0 ? x.toLowerCase() : x[0].toUpperCase() + x.slice(1).toLowerCase())).join('');
  return /^[a-zA-Z]/.test(k) ? k.slice(0, 40) : '';
};
const num = (v: string) => (v === '' ? undefined : Number(v));

/** Edit a list of field definitions: type, required, options or master list, and validation rules. */
export default function FieldBuilder({ fields, onChange, allowMaster = true, excludeMasterKey }: {
  fields: FormFieldDef[]; onChange: (f: FormFieldDef[]) => void; allowMaster?: boolean; excludeMasterKey?: string;
}) {
  const [masters, setMasters] = useState<{ key: string; name: string }[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { if (allowMaster) api('/master/types').then(setMasters).catch(() => setMasters([])); }, [allowMaster]);

  const set = (i: number, patch: Partial<FormFieldDef>) => onChange(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const move = (i: number, d: number) => {
    const n = [...fields]; const j = i + d; if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]]; onChange(n); setOpen(j);
  };
  const add = () => {
    let n = fields.length + 1;
    while (fields.some((f) => f.name === `field${n}`)) n++;
    onChange([...fields, { name: `field${n}`, label: `Field ${n}`, type: 'text' }]);
    setOpen(fields.length);
  };
  const setLabel = (i: number, label: string) => {
    const f = fields[i];
    // the key follows the label until someone edits the key by hand
    const auto = /^field\d+$/.test(f.name) || f.name === slug(f.label);
    set(i, { label, ...(auto && slug(label) && !fields.some((x, j) => j !== i && x.name === slug(label)) ? { name: slug(label) } : {}) });
  };

  return (
    <div className="space-y-2">
      {fields.map((f, i) => {
        const isOpen = open === i;
        const choice = f.type === 'select' || f.type === 'radio';
        const text = ['text', 'email', 'phone', 'textarea'].includes(f.type);
        return (
          <div key={i} className="rounded-lg border border-slate-200 dark:border-slate-700">
            <div className="flex items-center gap-2 p-2">
              <button type="button" className="min-w-0 flex-1 truncate text-left text-sm" onClick={() => setOpen(isOpen ? null : i)}>
                <b>{f.label || '(no label)'}</b>
                <span className="ml-2 text-xs text-slate-400">{TYPE_LABEL[f.type]}{f.required ? ' · required' : ''} · {f.name}</span>
              </button>
              <button type="button" className="btn-ghost !px-2 !py-0.5" onClick={() => move(i, -1)}>↑</button>
              <button type="button" className="btn-ghost !px-2 !py-0.5" onClick={() => move(i, 1)}>↓</button>
              <button type="button" className="btn-danger !px-2 !py-0.5" onClick={() => { onChange(fields.filter((_, j) => j !== i)); setOpen(null); }}>✕</button>
            </div>
            {isOpen && (
              <div className="grid gap-3 border-t border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-2">
                <div><label className="label">Label</label><input className="input" value={f.label} onChange={(e) => setLabel(i, e.target.value)} /></div>
                <div><label className="label">Key (storage name, unique)</label><input className="input font-mono" value={f.name} onChange={(e) => set(i, { name: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} /></div>
                <div><label className="label">Type</label>
                  <select className="input" value={f.type} onChange={(e) => set(i, { type: e.target.value as FormFieldType })}>
                    {FORM_FIELD_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                  </select></div>
                <div><label className="label">Width</label>
                  <select className="input" value={f.width ?? 'full'} onChange={(e) => set(i, { width: e.target.value as any })}><option value="full">Full</option><option value="half">Half</option></select></div>
                <div><label className="label">Placeholder</label><input className="input" value={f.placeholder ?? ''} onChange={(e) => set(i, { placeholder: e.target.value })} /></div>
                <div><label className="label">Help text</label><input className="input" value={f.helpText ?? ''} onChange={(e) => set(i, { helpText: e.target.value })} /></div>

                {choice && (
                  <div className="sm:col-span-2 space-y-2">
                    <label className="label">Choices come from</label>
                    <select className="input" value={f.masterKey ?? ''} onChange={(e) => set(i, { masterKey: e.target.value || undefined })}>
                      <option value="">Typed list (below)</option>
                      {masters.filter((m) => m.key !== excludeMasterKey).map((m) => <option key={m.key} value={m.key}>Master data: {m.name}</option>)}
                    </select>
                    {f.masterKey
                      ? <p className="text-xs text-slate-500">Choices are the active records of this master list and update automatically.</p>
                      : <textarea className="input" rows={4} placeholder="One option per line" value={(f.options ?? []).join('\n')} onChange={(e) => set(i, { options: e.target.value.split('\n') })} />}
                  </div>
                )}

                <div className="sm:col-span-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
                  <div className="mb-2 text-xs font-semibold uppercase text-slate-500">Validation</div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.required} onChange={(e) => set(i, { required: e.target.checked })} /> Required</label>
                    {f.required && <div><label className="label">Required message</label><input className="input" placeholder={`${f.label} is required`} value={f.requiredMessage ?? ''} onChange={(e) => set(i, { requiredMessage: e.target.value || undefined })} /></div>}
                    {(f.type === 'text' || f.type === 'textarea' || f.type === 'email' || f.type === 'phone') && (<>
                      <div><label className="label">Min length</label><input className="input" type="number" value={f.minLength ?? ''} onChange={(e) => set(i, { minLength: num(e.target.value) })} /></div>
                      <div><label className="label">Max length</label><input className="input" type="number" value={f.maxLength ?? ''} onChange={(e) => set(i, { maxLength: num(e.target.value) })} /></div>
                    </>)}
                    {f.type === 'number' && (<>
                      <div><label className="label">Min value</label><input className="input" type="number" value={f.min ?? ''} onChange={(e) => set(i, { min: num(e.target.value) })} /></div>
                      <div><label className="label">Max value</label><input className="input" type="number" value={f.max ?? ''} onChange={(e) => set(i, { max: num(e.target.value) })} /></div>
                    </>)}
                    {text && (<>
                      <div><label className="label">Pattern (regular expression)</label><input className="input font-mono" placeholder="^[A-Z]{2}$" value={f.pattern ?? ''} onChange={(e) => set(i, { pattern: e.target.value || undefined })} /></div>
                      <div><label className="label">Pattern error message</label><input className="input" value={f.patternMessage ?? ''} onChange={(e) => set(i, { patternMessage: e.target.value || undefined })} /></div>
                    </>)}
                    {(f.type === 'email' || f.type === 'phone') && <p className="text-xs text-slate-500 sm:col-span-2">{f.type === 'email' ? 'Email format' : 'Phone format'} is checked automatically.</p>}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="btn-ghost" onClick={add}>+ Add field</button>
    </div>
  );
}
