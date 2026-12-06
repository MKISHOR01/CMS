'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { adminHref } from '@/lib/paths';

export default function Screens() {
  const me = useMe();
  const [rows, setRows] = useState<any[]>([]);
  const [form, setForm] = useState({ key: '', name: '' });
  const [err, setErr] = useState('');
  const load = () => api('/screens').then(setRows);
  useEffect(() => { load(); }, []);
  const canCreate = me.role !== 'editor';
  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try { await api('/screens', { body: form }); setForm({ key: '', name: '' }); load(); } catch (e: any) { setErr(e.message); }
  }
  async function del(id: string) {
    if (!confirm('Delete this screen and all its widgets?')) return;
    await api(`/screens/${id}`, { method: 'DELETE' }); load();
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Screens</h1>
      {canCreate && (
        <form onSubmit={create} className="card flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1"><label className="label">Key (url id, e.g. home)</label><input className="input" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} /></div>
          <div className="flex-1"><label className="label">Name</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <button className="btn">Create screen</button>
        </form>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">Key</th><th className="th">Widgets</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-slate-200 dark:border-slate-700">
                <td className="td font-medium">{s.name}</td><td className="td">{s.key}</td><td className="td">{s._count.widgets}</td>
                <td className="td">{s.publishedVersion ? `Published v${s.publishedVersion}` : 'Draft'}</td>
                <td className="td flex gap-2 justify-end">
                  <Link href={adminHref(`/screens/${s.id}`)} className="btn-ghost">Edit</Link>
                  {me.role === 'super_admin' && <button className="btn-danger" onClick={() => del(s.id)}>Delete</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
