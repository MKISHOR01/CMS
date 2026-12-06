'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { adminHref } from '@/lib/paths';

export default function MasterList() {
  const me = useMe();
  const sa = me.role === 'super_admin';
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState({ key: '', name: '' });
  const [err, setErr] = useState('');
  const load = () => api('/master/types').then(setRows);
  useEffect(() => { load(); }, []);
  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try { await api('/master/types', { body: f }); setF({ key: '', name: '' }); load(); } catch (e: any) { setErr(e.message); }
  }
  async function del(r: any) {
    if (!confirm(`Delete "${r.name}" and all ${r._count.records} records? This cannot be undone.`)) return;
    try { await api(`/master/types/${r.id}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Master data</h1>
      <p className="text-sm text-slate-500">Reusable lists such as countries, categories or departments. {sa ? 'You define the fields; admins add the records.' : 'Open a list to add or edit its records.'} Use them as form choices or as a data source for widgets.</p>
      {sa && (
        <form onSubmit={create} className="card flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1"><label className="label">Key (e.g. countries)</label><input className="input" value={f.key} onChange={(e) => setF({ ...f, key: e.target.value })} /></div>
          <div className="flex-1"><label className="label">Name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <button className="btn">Create list</button>
        </form>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">Key</th><th className="th">Fields</th><th className="th">Records</th><th className="th">Public API</th><th className="th" /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
              <td className="td font-medium">{r.name}</td><td className="td">{r.key}</td><td className="td">{r.fields.length}</td><td className="td">{r._count.records}</td><td className="td">{r.isPublic ? 'Yes' : 'No'}</td>
              <td className="td flex justify-end gap-2">
                <Link href={adminHref(`/master/${r.id}`)} className="btn-ghost">Open</Link>
                {sa && <button className="btn-danger" onClick={() => del(r)}>Delete</button>}
              </td>
            </tr>))}
            {rows.length === 0 && <tr><td className="td text-slate-500" colSpan={6}>No master lists yet.</td></tr>}</tbody>
        </table>
      </div>
    </div>
  );
}
