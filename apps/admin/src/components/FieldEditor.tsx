'use client';
import { useEffect, useState } from 'react';
import { FieldDef } from '@cms/shared';
import { api } from '@/lib/api';
import MediaPicker from './MediaPicker';

/* Screens list for the "navigate" picker; fetched once and shared by all fields. */
let screensCache: { at: number; p: Promise<{ key: string; name: string }[]> } | null = null;
export const refreshScreens = () => { screensCache = null; };
function useScreens() {
  const [screens, setScreens] = useState<{ key: string; name: string }[]>([]);
  useEffect(() => {
    // cached for 15s so many fields share one request, but new screens show up soon
    if (!screensCache || Date.now() - screensCache.at > 15000) {
      screensCache = { at: Date.now(), p: api('/screens').then((r: any[]) => r.map((x) => ({ key: x.key, name: x.name }))).catch(() => { screensCache = null; return []; }) };
    }
    screensCache.p.then(setScreens);
  }, []);
  return screens;
}

/* Forms list for the Form widget picker (admins only; editors fall back to typing the key). */
let formsCache: { at: number; p: Promise<{ key: string; name: string; enabled: boolean }[] | null> } | null = null;
function useForms() {
  const [forms, setForms] = useState<{ key: string; name: string; enabled: boolean }[] | null>([]);
  useEffect(() => {
    if (!formsCache || Date.now() - formsCache.at > 15000) {
      formsCache = { at: Date.now(), p: api('/forms').then((r: any[]) => r.map((x) => ({ key: x.key, name: x.name, enabled: x.enabled }))).catch(() => null) };
    }
    formsCache.p.then(setForms);
  }, []);
  return forms;
}
function FormPicker({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const forms = useForms();
  if (forms === null) return <input className="input" placeholder="Form key" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  const known = forms.some((f) => f.key === value);
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select a form…</option>
      {value && !known && <option value={value}>{value} (not found)</option>}
      {forms.map((f) => <option key={f.key} value={f.key}>{f.name} ({f.key}){f.enabled ? '' : ' - disabled'}</option>)}
    </select>
  );
}

function ModelPicker({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const [models, setModels] = useState<{ key: string; name: string; enabled: boolean }[] | null>(null);
  useEffect(() => { api<{ key: string; name: string; enabled: boolean }[]>('/data-models').then(setModels).catch(() => setModels([])); }, []);
  if (models === null) return <input className="input" disabled placeholder="Loading…" />;
  const known = models.some((m) => m.key === value);
  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select a collection…</option>
      {value && !known && <option value={value}>{value} (not found)</option>}
      {models.map((m) => <option key={m.key} value={m.key}>{m.name} ({m.key}){m.enabled ? '' : ' - off'}</option>)}
    </select>
  );
}

const TYPE_LABEL: Record<string, string> = { none: 'None', navigate: 'Go to a screen', link: 'Open a link (URL)' };

/** Value input whose mode follows the sibling action-type field. */
function ActionValue({ mode, value, onChange }: { mode: string; value?: string; onChange: (v: string) => void }) {
  const screens = useScreens();
  if (mode === 'navigate') {
    const known = screens.some((s) => s.key === value);
    return (
      <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select a screen…</option>
        {value && !known && <option value={value}>{value} (not found)</option>}
        {screens.map((s) => <option key={s.key} value={s.key}>{s.name} ({s.key})</option>)}
      </select>
    );
  }
  return <input className="input" placeholder="https://example.com, mailto:, tel: or /path" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
}

export function ImageInput({ value, onChange }: { value?: string; onChange: (v: string) => void }) {
  const [picking, setPicking] = useState(false);
  async function upload(f?: File) {
    if (!f) return;
    const form = new FormData(); form.append('file', f);
    try { const r = await api('/uploads', { form }); onChange(r.url); } catch (e: any) { alert(e.message); }
  }
  return (
    <div className="space-y-1">
      <input className="input" placeholder="https://… or upload" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      <div className="flex flex-wrap items-center gap-2">
        <input type="file" accept="image/*" className="text-xs" onChange={(e) => upload(e.target.files?.[0])} />
        <button type="button" className="btn-ghost !px-2 !py-1 text-xs" onClick={() => setPicking(true)}>Choose from library</button>
      </div>
      {picking && <MediaPicker onClose={() => setPicking(false)} onPick={(u) => { onChange(u); setPicking(false); }} />}
      {value && <img src={value} alt="" className="h-16 rounded object-cover" />}
    </div>
  );
}

export function Field({ def, value, onChange }: { def: FieldDef; value: any; onChange: (v: any) => void }) {
  switch (def.type) {
    case 'textarea': return <textarea className="input" rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    case 'number': return <input className="input" type="number" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />;
    case 'boolean': return <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
    case 'color':
      return (
        <div className="flex gap-2">
          <input type="color" className="h-9 w-12 rounded" value={/^#[0-9a-f]{6}$/i.test(value ?? '') ? value : '#ffffff'} onChange={(e) => onChange(e.target.value)} />
          <input className="input" value={value ?? ''} placeholder="#rrggbb" onChange={(e) => onChange(e.target.value || undefined)} />
        </div>
      );
    case 'select':
      return (
        <select className="input" value={value ?? def.options?.[0]} onChange={(e) => onChange(e.target.value)}>
          {def.options?.map((o) => <option key={o} value={o}>{TYPE_LABEL[o] ?? o}</option>)}
        </select>
      );
    case 'model': return <ModelPicker value={value} onChange={onChange} />;
    case 'form': return <FormPicker value={value} onChange={onChange} />;
    case 'image': return <ImageInput value={value} onChange={onChange} />;
    case 'list': {
      const items: any[] = Array.isArray(value) ? value : [];
      const move = (i: number, d: number) => {
        const n = [...items]; const j = i + d; if (j < 0 || j >= n.length) return;
        [n[i], n[j]] = [n[j], n[i]]; onChange(n);
      };
      return (
        <div className="space-y-2">
          {items.map((it, i) => (
            <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>#{i + 1}</span>
                <span className="flex gap-1">
                  <button type="button" className="btn-ghost !px-2 !py-0.5" onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className="btn-ghost !px-2 !py-0.5" onClick={() => move(i, 1)}>↓</button>
                  <button type="button" className="btn-danger !px-2 !py-0.5" onClick={() => onChange(items.filter((_, j) => j !== i))}>✕</button>
                </span>
              </div>
              {def.itemFields && <Form fields={def.itemFields} values={it} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />}
            </div>
          ))}
          <button type="button" className="btn-ghost" onClick={() => onChange([...items, {}])}>+ Add</button>
        </div>
      );
    }
    default: return <input className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
  }
}

export function Form({ fields, values, onChange }: { fields: FieldDef[]; values: Record<string, any>; onChange: (v: Record<string, any>) => void }) {
  const change = (f: FieldDef, v: any) => {
    const next = { ...values, [f.name]: v };
    // changing an action type clears the dependent value (a screen key is not a URL)
    for (const g of fields) if (g.typeField === f.name) next[g.name] = '';
    onChange(next);
  };
  return (
    <div className="space-y-3">
      {fields.map((f) => {
        if (f.typeField) {
          const mode = values?.[f.typeField] ?? 'none';
          if (mode === 'none') return null;
          return (
            <div key={f.name}>
              <label className="label">{mode === 'navigate' ? 'Screen' : 'URL'}</label>
              <ActionValue mode={mode} value={values?.[f.name]} onChange={(v) => change(f, v)} />
            </div>
          );
        }
        return (
          <div key={f.name}>
            <label className="label">{f.label}</label>
            <Field def={f} value={values?.[f.name]} onChange={(v) => change(f, v)} />
            {f.help && <p className="mt-1 text-xs text-slate-400">{f.help}</p>}
          </div>
        );
      })}
    </div>
  );
}
