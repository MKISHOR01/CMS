'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { FormFieldDef } from '@cms/shared';
import { API, api } from '@/lib/api';
import { DynamicFields } from '@/components/FormWidget';

const lookup = (key: string) => api<string[]>(`/master/lookup/${encodeURIComponent(key)}`);
const BADGE: Record<string, string> = { new: 'bg-blue-100 text-blue-800', read: 'bg-amber-100 text-amber-800', done: 'bg-green-100 text-green-800' };
const show = (v: any) => (v === true ? 'Yes' : v === false ? 'No' : v ?? '');

export default function Entries() {
  const { id } = useParams<{ id: string }>();
  const [form, setForm] = useState<any>(null);
  const [data, setData] = useState<{ items: any[]; total: number; page: number; pageSize: number }>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(20);
  const [status, setStatus] = useState('');
  const [edit, setEdit] = useState<any | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');

  useEffect(() => { api(`/forms/${id}`).then(setForm); }, [id]);
  const load = useCallback(() => {
    api(`/forms/${id}/submissions?page=${page}&pageSize=${size}${status ? `&status=${status}` : ''}`).then(setData);
  }, [id, page, size, status]);
  useEffect(() => { load(); }, [load]);

  async function open(s: any) {
    setErrors({}); setMsg('');
    setEdit({ ...s });
    if (s.status === 'new') { await api(`/forms/${id}/submissions/${s.id}`, { method: 'PATCH', body: { status: 'read' } }); load(); setEdit({ ...s, status: 'read' }); }
  }
  async function save() {
    setMsg(''); setErrors({});
    try {
      const saved = await api(`/forms/${id}/submissions/${edit.id}`, { method: 'PATCH', body: { data: edit.data, status: edit.status, note: edit.note ?? '' } });
      setEdit(saved); setMsg('Saved'); load();
    } catch (e: any) { if (e.errors) setErrors(e.errors); setMsg(e.errors ? 'Please fix the highlighted fields' : e.message); }
  }
  async function del(sid: string) {
    if (!confirm('Delete this entry? This cannot be undone.')) return;
    await api(`/forms/${id}/submissions/${sid}`, { method: 'DELETE' }); setEdit(null); load();
  }
  async function exportCsv() {
    const res = await fetch(`${API}/forms/${id}/export`, { headers: { authorization: `Bearer ${localStorage.getItem('at')}` } });
    if (!res.ok) { alert('Export failed'); return; }
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a'); a.href = url; a.download = `${form.key}-entries.csv`; a.click(); URL.revokeObjectURL(url);
  }

  if (!form) return <p className="text-sm text-slate-500">Loading…</p>;
  const fields: FormFieldDef[] = form.fields;
  const cols = fields.slice(0, 4);
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{form.name} <span className="text-sm font-normal text-slate-500">{data.total} entries</span></h1>
        <div className="flex items-center gap-2">
          <select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option><option value="new">New</option><option value="read">Read</option><option value="done">Done</option>
          </select>
          <select className="input !w-auto" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(1); }}>{[10, 20, 50, 100].map((n) => <option key={n} value={n}>{n} per page</option>)}</select>
          <button className="btn-ghost" onClick={exportCsv}>Export CSV</button>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-3">
          <div className="card overflow-x-auto p-0">
            <table className="w-full">
              <thead><tr><th className="th">Received</th>{cols.map((f) => <th key={f.name} className="th">{f.label}</th>)}<th className="th">Status</th></tr></thead>
              <tbody>{data.items.map((s) => (
                <tr key={s.id} onClick={() => open(s)} className={`cursor-pointer border-t border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700 ${edit?.id === s.id ? 'bg-indigo-50 dark:bg-slate-700' : ''}`}>
                  <td className="td whitespace-nowrap">{new Date(s.createdAt).toLocaleString()}</td>
                  {cols.map((f) => <td key={f.name} className="td max-w-[180px] truncate">{show(s.data[f.name])}</td>)}
                  <td className="td"><span className={`rounded px-2 py-0.5 text-xs ${BADGE[s.status] ?? ''}`}>{s.status}</span></td>
                </tr>))}
                {data.items.length === 0 && <tr><td className="td text-slate-500" colSpan={cols.length + 2}>No entries.</td></tr>}</tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span>Page {data.page} / {pages}</span>
            <div className="flex gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
          </div>
        </div>

        <div className="card h-fit space-y-3">
          {!edit ? <p className="text-sm text-slate-500">Select an entry to view or update it.</p> : (
            <>
              <div className="text-xs text-slate-500">Received {new Date(edit.createdAt).toLocaleString()}</div>
              <DynamicFields variant="admin" fields={fields} values={edit.data} errors={errors} loadOptions={lookup}
                onChange={(n, v) => { setEdit({ ...edit, data: { ...edit.data, [n]: v } }); if (errors[n]) setErrors({ ...errors, [n]: '' }); }} />
              <div><label className="label">Status</label>
                <select className="input" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                  <option value="new">New</option><option value="read">Read</option><option value="done">Done</option>
                </select></div>
              <div><label className="label">Internal note (visitors never see this)</label>
                <textarea className="input" rows={3} value={edit.note ?? ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></div>
              {msg && <p className={`text-sm ${msg === 'Saved' ? 'text-green-600' : 'text-red-600'}`}>{msg}</p>}
              <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-danger" onClick={() => del(edit.id)}>Delete</button></div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
