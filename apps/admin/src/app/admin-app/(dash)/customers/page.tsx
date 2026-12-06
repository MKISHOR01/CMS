'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export default function Customers() {
  const [data, setData] = useState<{ total: number; items: any[] }>({ total: 0, items: [] });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { api(`/shop-admin/customers?page=${page}&search=${encodeURIComponent(search)}`).then(setData); }, [page, search]);
  const pages = Math.max(1, Math.ceil(data.total / 30));
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Customers</h1>
      <input className="input !w-72" placeholder="Search by name or phone" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">Phone</th><th className="th">Orders</th><th className="th">Joined</th><th className="th">Last seen</th></tr></thead>
          <tbody>{data.items.map((c) => (
            <tr key={c.id} className="border-t border-slate-200 dark:border-slate-700">
              <td className="td">{c.name ?? '—'}</td><td className="td"><a className="underline" href={`tel:${c.phone}`}>{c.phone}</a></td><td className="td">{c.orders}</td>
              <td className="td">{new Date(c.createdAt).toLocaleDateString()}</td><td className="td">{c.lastLoginAt ? new Date(c.lastLoginAt).toLocaleDateString() : '—'}</td>
            </tr>))}
            {data.items.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No customers yet.</td></tr>}</tbody>
        </table>
      </div>
      <div className="flex items-center justify-between text-sm"><span>{data.total} customers · page {page} / {pages}</span>
        <div className="flex gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div></div>
    </div>
  );
}
