'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { adminHref } from '@/lib/paths';
export default function DataHome() {
  const sa = useMe().role === 'super_admin';
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => api('/data-models').then(setRows).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  async function del(m: any) {
    if (!confirm(`Delete "${m.name}" and all ${m._count.records} records? This cannot be undone.`)) return;
    try { await api(`/data-models/${m.key}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); }
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Custom data</h1>
        {sa && <Link href={adminHref('/data/models/new')} className="btn">New collection</Link>}
      </div>
      <p className="text-sm text-slate-500">Collections hold anything your site needs: courses, listings, products, events, team members. {sa ? 'You define the fields once; the team adds the records. Each public collection gets list and detail pages at /d/<key>, and a "Data list" section you can place on any screen.' : 'Open a collection to add or edit its records.'}</p>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Collection</th><th className="th">Key</th><th className="th">Fields</th><th className="th">Records</th><th className="th">Website</th><th className="th" /></tr></thead>
          <tbody>
            {(rows ?? []).map((m) => (
              <tr key={m.key} className="border-t border-slate-200 dark:border-slate-700">
                <td className="td font-medium">{m.pluralName}</td><td className="td">{m.key}</td><td className="td">{m.fields.length}</td><td className="td">{m._count.records}</td>
                <td className="td">{!m.enabled ? 'Off' : m.publicRead ? `Public at /d/${m.key}` : 'Private'}</td>
                <td className="td flex justify-end gap-2">
                  <Link href={adminHref(`/data/${m.key}`)} className="btn-ghost">Records</Link>
                  {sa && <Link href={adminHref(`/data/models/${m.key}`)} className="btn-ghost">Fields</Link>}
                  {sa && <button className="btn-danger" onClick={() => del(m)}>Delete</button>}
                </td>
              </tr>))}
            {rows && rows.length === 0 && <tr><td className="td text-slate-500" colSpan={6}>No collections yet.{sa ? ' Create one to get started.' : ''}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
