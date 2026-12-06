'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { FormFieldDef, validateSubmission } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import FieldBuilder from '@/components/FieldBuilder';
import { DynamicFields } from '@/components/FormWidget';

const lookup = (key: string) => api<string[]>(`/master/lookup/${encodeURIComponent(key)}`);

export default function MasterEditor() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const sa = me.role === 'super_admin';
  const [type, setType] = useState<any>(null);
  const [tab, setTab] = useState<'records' | 'schema'>('records');

  const loadType = useCallback(() => api(`/master/types/${id}`).then(setType), [id]);
  useEffect(() => { loadType(); }, [loadType]);
  if (!type) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{type.name} <span className="text-sm font-normal text-slate-500">{type.key}</span></h1>
          <p className="text-sm text-slate-500">Label field: <b>{type.labelField || 'not set'}</b> (shown as the choice in forms)</p>
        </div>
        <div className="flex gap-2">
          <button className={tab === 'records' ? 'btn' : 'btn-ghost'} onClick={() => setTab('records')}>Records</button>
          {sa && <button className={tab === 'schema' ? 'btn' : 'btn-ghost'} onClick={() => setTab('schema')}>Fields & settings</button>}
        </div>
      </div>
      {tab === 'records' ? <Records type={type} /> : <Schema type={type} onSaved={(t) => setType(t)} />}
    </div>
  );
}

function Schema({ type, onSaved }: { type: any; onSaved: (t: any) => void }) {
  const [t, setT] = useState<any>(type);
  const [msg, setMsg] = useState('');
  async function save() {
    try {
      const { name, description, fields, labelField, isPublic } = t;
      const saved = await api(`/master/types/${type.id}`, { method: 'PATCH', body: { name, description: description ?? '', fields, labelField, isPublic } });
      setT(saved); onSaved(saved); setMsg('Saved');
    } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-2">
        <div><label className="label">Name</label><input className="input" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></div>
        <div><label className="label">Label field (shown as the choice in forms; values must be unique)</label>
          <select className="input" value={t.labelField} onChange={(e) => setT({ ...t, labelField: e.target.value })}>
            {t.fields.map((f: FormFieldDef) => <option key={f.name} value={f.name}>{f.label} ({f.name})</option>)}
          </select></div>
        <div className="sm:col-span-2"><label className="label">Description</label><input className="input" value={t.description ?? ''} onChange={(e) => setT({ ...t, description: e.target.value })} /></div>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={t.isPublic} onChange={(e) => setT({ ...t, isPublic: e.target.checked })} /> Expose active records without login at <code>/public/master/{t.key}</code></label>
      </div>
      <div className="card space-y-2"><h2 className="font-medium">Fields of each record</h2>
        <p className="text-xs text-slate-500">Removing a field hides it but keeps the data already saved in records.</p>
        <FieldBuilder fields={t.fields} onChange={(fields) => setT({ ...t, fields })} excludeMasterKey={type.key} /></div>
      <div className="flex items-center gap-3"><button className="btn" onClick={save}>Save</button><span className="text-sm text-red-600">{msg}</span></div>
    </div>
  );
}

function Records({ type }: { type: any }) {
  const fields: FormFieldDef[] = type.fields;
  const [data, setData] = useState<{ items: any[]; total: number; page: number; pageSize: number }>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [edit, setEdit] = useState<{ id?: string; data: Record<string, any>; active: boolean; sortOrder?: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    api(`/master/types/${type.id}/records?page=${page}&pageSize=20&search=${encodeURIComponent(search)}`).then(setData);
  }, [type.id, page, search]);
  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit) return;
    setMsg('');
    // browser check for instant feedback; the API checks again
    const local = validateSubmission(fields.map((f) => (f.masterKey ? { ...f, options: undefined } : f)).filter((f) => !f.masterKey), edit.data);
    if (!local.ok) { setErrors(local.errors); return; }
    try {
      const body = { data: edit.data, active: edit.active, sortOrder: edit.sortOrder };
      if (edit.id) await api(`/master/records/${edit.id}`, { method: 'PATCH', body }); else await api(`/master/types/${type.id}/records`, { body });
      setEdit(null); setErrors({}); load();
    } catch (e: any) {
      if (e.errors) setErrors(e.errors);
      setMsg(e.errors ? '' : e.message);
    }
  }
  async function del(rid: string) { if (confirm('Delete this record?')) { await api(`/master/records/${rid}`, { method: 'DELETE' }); load(); } }
  async function toggle(r: any) { await api(`/master/records/${r.id}`, { method: 'PATCH', body: { active: !r.active } }); load(); }
  const cols = fields.slice(0, 5);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const show = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : v ?? '');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="input !w-64" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        <button className="btn" onClick={() => { setEdit({ data: Object.fromEntries(fields.filter((f) => f.type === 'checkbox').map((f) => [f.name, false])), active: true }); setErrors({}); setMsg(''); }}>+ Add record</button>
        <span className="text-sm text-slate-500">{data.total} records</span>
      </div>

      {edit && (
        <div className="card space-y-3">
          <h2 className="font-medium">{edit.id ? 'Edit record' : 'New record'}</h2>
          <DynamicFields variant="admin" fields={fields} values={edit.data} errors={errors} loadOptions={lookup}
            onChange={(n, v) => { setEdit({ ...edit, data: { ...edit.data, [n]: v } }); if (errors[n]) setErrors({ ...errors, [n]: '' }); }} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Active (inactive records are hidden from forms and widgets)</label>
            <div><label className="label">Order (lower first)</label><input className="input" type="number" value={edit.sortOrder ?? ''} placeholder="auto" onChange={(e) => setEdit({ ...edit, sortOrder: e.target.value === '' ? undefined : Number(e.target.value) })} /></div>
          </div>
          {msg && !Object.keys(errors).length && <p className="text-sm text-red-600">{msg}</p>}
          <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr>{cols.map((f) => <th key={f.name} className="th">{f.label}</th>)}<th className="th">Order</th><th className="th">Active</th><th className="th" /></tr></thead>
          <tbody>{data.items.map((r) => (
            <tr key={r.id} className={`border-t border-slate-200 dark:border-slate-700 ${r.active ? '' : 'opacity-50'}`}>
              {cols.map((f) => <td key={f.name} className="td max-w-xs truncate">{show(r.data[f.name])}</td>)}
              <td className="td">{r.sortOrder}</td>
              <td className="td"><input type="checkbox" checked={r.active} onChange={() => toggle(r)} /></td>
              <td className="td flex justify-end gap-2">
                <button className="btn-ghost" onClick={() => { setEdit({ id: r.id, data: r.data, active: r.active, sortOrder: r.sortOrder }); setErrors({}); setMsg(''); }}>Edit</button>
                <button className="btn-danger" onClick={() => del(r.id)}>Delete</button>
              </td>
            </tr>))}
            {data.items.length === 0 && <tr><td className="td text-slate-500" colSpan={cols.length + 3}>No records.</td></tr>}</tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span>Page {data.page} / {pages}</span>
        <div className="flex gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
      </div>
    </div>
  );
}
