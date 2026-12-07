'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { RecordFieldDef } from '@cms/shared';
import { api } from '@/lib/api';
import { ImageInput } from '@/components/FieldEditor';
/** Records of one collection. The form is generated from the collection's fields. */
export default function Records() {
  const { key } = useParams<{ key: string }>();
  const [model, setModel] = useState<any>(null); const [items, setItems] = useState<any[]>([]); const [total, setTotal] = useState(0);
  const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<{ id?: string; data: Record<string, any>; published: boolean } | null>(null);
  const [errs, setErrs] = useState<string[]>([]); const [loadErr, setLoadErr] = useState('');
  const load = useCallback(() => api(`/records/${key}?page=${page}&pageSize=25${q ? `&q=${encodeURIComponent(q)}` : ''}`).then((r) => { setModel(r.model); setItems(r.items); setTotal(r.total); setLoadErr(''); }).catch((e) => setLoadErr(e.message)), [key, q, page]);
  useEffect(() => { load(); }, [load]);
  if (loadErr) return <p role="alert" className="text-sm text-red-600">{loadErr}</p>;
  if (!model) return <p className="text-sm text-slate-500">Loading…</p>;
  const fields: RecordFieldDef[] = model.fields;
  async function save() {
    setErrs([]);
    try {
      if (edit!.id) await api(`/records/${key}/${edit!.id}`, { method: 'PUT', body: { data: edit!.data, published: edit!.published } });
      else await api(`/records/${key}`, { body: { data: edit!.data, published: edit!.published } });
      setEdit(null); load();
    } catch (e: any) { setErrs(String(e.message).split('. ')); }
  }
  async function del(r: any) { if (confirm(`Delete "${r.title}"?`)) { await api(`/records/${key}/${r.id}`, { method: 'DELETE' }); load(); } }
  async function toggle(r: any) { await api(`/records/${key}/${r.id}`, { method: 'PUT', body: { published: !r.published } }); load(); }
  const set = (name: string, v: any) => setEdit((e) => (e ? { ...e, data: { ...e.data, [name]: v } } : e));
  const control = (f: RecordFieldDef) => {
    const v = edit!.data[f.name];
    switch (f.type) {
      case 'textarea': return <textarea className="input" rows={4} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
      case 'boolean': return <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v === true} onChange={(e) => set(f.name, e.target.checked)} /> Yes</label>;
      case 'select': return <select className="input" value={v ?? ''} onChange={(e) => set(f.name, e.target.value)}><option value="">Select…</option>{f.options?.map((o) => <option key={o}>{o}</option>)}</select>;
      case 'image': return <ImageInput value={v ?? ''} onChange={(x) => set(f.name, x)} />;
      case 'number': return <input className="input" type="number" value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
      case 'date': return <input className="input" type="date" value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
      default: return <input className="input" type={f.type === 'email' ? 'email' : 'text'} value={v ?? ''} onChange={(e) => set(f.name, e.target.value)} />;
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{model.pluralName}</h1>
        <div className="flex gap-2"><input className="input" placeholder="Search by title" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search" /><button className="btn" onClick={() => { setErrs([]); setEdit({ data: {}, published: true }); }}>Add {model.name.toLowerCase()}</button></div>
      </div>
      {edit && (
        <div className="card space-y-3">
          <h2 className="font-semibold">{edit.id ? `Edit ${model.name.toLowerCase()}` : `New ${model.name.toLowerCase()}`}</h2>
          {fields.map((f) => <div key={f.name}><label className="label">{f.label}{f.required ? ' *' : ''}</label>{control(f)}{f.help && <p className="text-xs text-slate-500">{f.help}</p>}</div>)}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.published} onChange={(e) => setEdit({ ...edit, published: e.target.checked })} /> Published (visible on the website)</label>
          {errs.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-red-600">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">{fields.find((f) => f.name === model.titleField)?.label ?? 'Title'}</th><th className="th">Address</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
                <td className="td font-medium">{r.title}</td><td className="td text-slate-500">/d/{key}/{r.slug}</td><td className="td">{r.published ? 'Published' : 'Draft'}</td>
                <td className="td flex justify-end gap-2"><button className="btn-ghost" onClick={() => toggle(r)}>{r.published ? 'Unpublish' : 'Publish'}</button><button className="btn-ghost" onClick={() => { setErrs([]); setEdit({ id: r.id, data: r.data, published: r.published }); }}>Edit</button><button className="btn-danger" onClick={() => del(r)}>Delete</button></td>
              </tr>))}
            {items.length === 0 && <tr><td className="td text-slate-500" colSpan={4}>Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {total > 25 && <div className="flex items-center gap-2 text-sm"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(total / 25)}</span><button className="btn-ghost" disabled={page * 25 >= total} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
  );
}
