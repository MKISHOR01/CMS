'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { LOG_LEVELS } from '@cms/shared';
import { api } from '@/lib/api';

const COLOR: Record<string, string> = { debug: 'bg-slate-200 text-slate-700', info: 'bg-blue-100 text-blue-800', warn: 'bg-amber-100 text-amber-800', error: 'bg-red-100 text-red-800' };

export default function Logs() {
  const [data, setData] = useState<{ items: any[]; total: number; page: number; pageSize: number }>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number | ''>('');
  const [level, setLevel] = useState('');
  const [type, setType] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    const q = new URLSearchParams({ page: String(page) });
    if (pageSize) q.set('pageSize', String(pageSize));
    if (level) q.set('level', level);
    if (type) q.set('type', type);
    if (search) q.set('search', search);
    api(`/logs?${q}`).then(setData);
  }, [page, pageSize, level, type, search]);
  useEffect(() => { load(); }, [load]);

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Logs</h1>
      <div className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <div><label className="label">Search</label><input className="input" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
        <div><label className="label">Level</label><select className="input" value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }}><option value="">All</option>{LOG_LEVELS.map((l) => <option key={l}>{l}</option>)}</select></div>
        <div><label className="label">Type</label><select className="input" value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}><option value="">All</option><option>audit</option><option>request</option><option>system</option></select></div>
        <div><label className="label">Page size</label><select className="input" value={pageSize} onChange={(e) => { setPageSize(e.target.value ? Number(e.target.value) : ''); setPage(1); }}><option value="">Default</option>{[10, 20, 50, 100, 200].map((n) => <option key={n}>{n}</option>)}</select></div>
        <button className="btn-ghost" onClick={load}>Refresh</button>
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Time</th><th className="th">Level</th><th className="th">Type</th><th className="th">User</th><th className="th">Message</th></tr></thead>
          <tbody>{data.items.map((l) => (
            <Fragment key={l.id}>
              <tr className="cursor-pointer border-t border-slate-200 dark:border-slate-700" onClick={() => setOpen(open === l.id ? null : l.id)}>
                <td className="td whitespace-nowrap">{new Date(l.createdAt).toLocaleString()}</td>
                <td className="td"><span className={`rounded px-2 py-0.5 text-xs ${COLOR[l.level]}`}>{l.level}</span></td>
                <td className="td">{l.type}</td><td className="td">{l.userEmail}</td><td className="td min-w-[200px]">{l.message}</td>
              </tr>
              {open === l.id && <tr><td colSpan={5} className="bg-slate-50 p-3 dark:bg-slate-900"><pre className="whitespace-pre-wrap text-xs">{JSON.stringify(l, null, 2)}</pre></td></tr>}
            </Fragment>))}
            {data.items.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No logs.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm">
        <span>{data.total} entries · page {data.page} / {pages}</span>
        <div className="flex gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
      </div>
    </div>
  );
}
