'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { RECORD_FIELD_TYPES, RecordFieldDef, sanitizeModelDef } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { adminHref } from '@/lib/paths';
const TYPE_LABEL: Record<string, string> = { text: 'Short text', textarea: 'Long text', number: 'Number', boolean: 'Yes / no', select: 'Choice list', date: 'Date', email: 'Email', url: 'Web link', image: 'Picture' };
const blank = (): RecordFieldDef => ({ name: '', label: '', type: 'text' });
/** Define a collection: its fields and which ones become the card title, subtitle and picture. Super admin only. */
export default function ModelEditor() {
  const { key } = useParams<{ key: string }>();
  const isNew = key === 'new';
  const me = useMe(); const router = useRouter();
  const [k, setK] = useState('');
  const [m, setM] = useState<any>({ name: '', pluralName: '', description: '', fields: [{ name: 'title', label: 'Title', type: 'text', required: true }], titleField: 'title', subtitleField: '', imageField: '', publicRead: true, enabled: true });
  const [errs, setErrs] = useState<string[]>([]); const [saved, setSaved] = useState(false);
  useEffect(() => { if (!isNew) api(`/data-models/${key}`).then((d) => setM({ ...d, subtitleField: d.subtitleField ?? '', imageField: d.imageField ?? '' })); }, [key, isNew]);
  if (me.role !== 'super_admin') return <p className="text-sm text-slate-500">Only the super admin can change a collection's fields.</p>;
  const fields: RecordFieldDef[] = m.fields;
  const setField = (i: number, patch: Partial<RecordFieldDef>) => setM({ ...m, fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const move = (i: number, d: number) => { const n = [...fields]; const j = i + d; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; setM({ ...m, fields: n }); };
  async function save() {
    setErrs([]); setSaved(false);
    const body = { ...m, subtitleField: m.subtitleField || null, imageField: m.imageField || null };
    const check = sanitizeModelDef(body); // same rules as the server, so mistakes show up at once
    if (!check.value) return setErrs(check.errors);
    try {
      if (isNew) {
        if (!/^[a-z][a-z0-9-]{0,39}$/.test(k)) return setErrs(['The key must be lowercase letters, digits or dashes, starting with a letter']);
        await api('/data-models', { body: { key: k, def: body } }); router.replace(adminHref(`/data/models/${k}`));
      } else { await api(`/data-models/${key}`, { method: 'PUT', body }); setSaved(true); }
    } catch (e: any) { setErrs(String(e.message).split('. ')); }
  }
  const inp = (label: string, node: React.ReactNode) => <div><label className="label">{label}</label>{node}</div>;
  return (
    <div className="max-w-4xl space-y-4">
      <h1 className="text-2xl font-semibold">{isNew ? 'New collection' : `Fields of ${m.name}`}</h1>
      <div className="card grid gap-3 sm:grid-cols-2">
        {isNew && inp('Key (cannot change later, e.g. courses)', <input className="input" value={k} onChange={(e) => setK(e.target.value)} />)}
        {inp('Name (one item, e.g. Course)', <input className="input" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />)}
        {inp('Plural name (e.g. Courses)', <input className="input" value={m.pluralName} onChange={(e) => setM({ ...m, pluralName: e.target.value })} />)}
        {inp('Description (optional)', <input className="input" value={m.description ?? ''} onChange={(e) => setM({ ...m, description: e.target.value })} />)}
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={m.publicRead} onChange={(e) => setM({ ...m, publicRead: e.target.checked })} /> Visitors can see published records (website and app)</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={m.enabled} onChange={(e) => setM({ ...m, enabled: e.target.checked })} /> Collection is on</label>
      </div>
      <div className="card space-y-2">
        <h2 className="font-semibold">Fields</h2>
        {fields.map((f, i) => (
          <div key={i} className="space-y-2 rounded-lg border border-slate-200 p-2 dark:border-slate-700">
            <div className="grid gap-2 sm:grid-cols-4">
              <input className="input" placeholder="Name (e.g. price)" value={f.name} onChange={(e) => setField(i, { name: e.target.value })} aria-label="Field name" />
              <input className="input" placeholder="Label shown" value={f.label} onChange={(e) => setField(i, { label: e.target.value })} aria-label="Field label" />
              <select className="input" value={f.type} onChange={(e) => setField(i, { type: e.target.value as any })} aria-label="Field type">{RECORD_FIELD_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.required} onChange={(e) => setField(i, { required: e.target.checked })} /> Required</label>
            </div>
            {f.type === 'select' && <input className="input" placeholder="Choices, separated by commas" value={(f.options ?? []).join(', ')} onChange={(e) => setField(i, { options: e.target.value.split(',').map((s) => s.trim()) })} aria-label="Choices" />}
            {f.type === 'number' && <div className="grid grid-cols-2 gap-2"><input className="input" type="number" placeholder="Smallest" value={f.min ?? ''} onChange={(e) => setField(i, { min: e.target.value === '' ? undefined : Number(e.target.value) })} /><input className="input" type="number" placeholder="Largest" value={f.max ?? ''} onChange={(e) => setField(i, { max: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>}
            <div className="flex gap-1"><button type="button" className="btn-ghost" onClick={() => move(i, -1)}>↑</button><button type="button" className="btn-ghost" onClick={() => move(i, 1)}>↓</button><button type="button" className="btn-danger" onClick={() => setM({ ...m, fields: fields.filter((_, j) => j !== i) })}>Remove</button></div>
          </div>
        ))}
        <button type="button" className="btn-ghost" onClick={() => setM({ ...m, fields: [...fields, blank()] })}>+ Add field</button>
      </div>
      <div className="card grid gap-3 sm:grid-cols-3">
        {inp('Title field (short text)', <select className="input" value={m.titleField} onChange={(e) => setM({ ...m, titleField: e.target.value })}>{fields.filter((f) => f.type === 'text' && f.name).map((f) => <option key={f.name} value={f.name}>{f.label || f.name}</option>)}</select>)}
        {inp('Subtitle on cards (optional)', <select className="input" value={m.subtitleField} onChange={(e) => setM({ ...m, subtitleField: e.target.value })}><option value="">None</option>{fields.filter((f) => ['text', 'select', 'number', 'date'].includes(f.type) && f.name).map((f) => <option key={f.name} value={f.name}>{f.label || f.name}</option>)}</select>)}
        {inp('Picture on cards (optional)', <select className="input" value={m.imageField} onChange={(e) => setM({ ...m, imageField: e.target.value })}><option value="">None</option>{fields.filter((f) => f.type === 'image' && f.name).map((f) => <option key={f.name} value={f.name}>{f.label || f.name}</option>)}</select>)}
      </div>
      {errs.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-red-600">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
      {saved && <p className="text-sm text-green-600">Saved.</p>}
      <button className="btn" onClick={save}>{isNew ? 'Create collection' : 'Save'}</button>
    </div>
  );
}
