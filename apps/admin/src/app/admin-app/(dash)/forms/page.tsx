'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { adminHref } from '@/lib/paths';

export default function Forms() {
  const me = useMe();
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ key: '', name: '' });
  const [err, setErr] = useState('');
  const load = () => api('/forms').then(setRows);
  useEffect(() => { load(); }, []);
  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try { await api('/forms', { body: f }); setF({ key: '', name: '' }); load(); } catch (e: any) { setErr(e.message); }
  }
  async function del(r: any) {
    if (!confirm(`Delete "${r.name}" and its ${r._count.submissions} saved submissions? This cannot be undone.`)) return;
    try { await api(`/forms/${r.id}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Forms</h1>
      <p className="text-sm text-slate-500">Build a form, then add it to any screen with the Form widget. Submissions are saved here.</p>
      <form onSubmit={create} className="card flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1"><label className="label">Key (e.g. contact-us)</label><input className="input" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></div>
        <div className="flex-1"><label className="label">Name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <button className="btn">Create form</button>
      </form>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">Key</th><th className="th">Fields</th><th className="th">Submissions</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
              <td className="td font-medium">{r.name}</td><td className="td">{r.key}</td><td className="td">{r.fields.length}</td><td className="td">{r._count.submissions}</td>
              <td className="td">{r.enabled ? 'Enabled' : 'Disabled'}</td>
              <td className="td flex justify-end gap-2">
                <Link href={adminHref(`/forms/${r.id}`)} className="btn-ghost">Open</Link>
                {me.role === 'super_admin' && <button className="btn-danger" onClick={() => del(r)}>Delete</button>}
              </td>
            </tr>))}
            {rows.length === 0 && <tr><td className="td text-slate-500" colSpan={6}>No forms yet.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}
