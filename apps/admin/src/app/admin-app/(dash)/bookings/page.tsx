'use client';
import { useCallback, useEffect, useState } from 'react';
import { BOOKING_STATUS_LABEL, BOOKING_TRANSITIONS, BookingStatus, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const NEXT_LABEL: Partial<Record<BookingStatus, string>> = { confirmed: 'Confirm', completed: 'Mark done', no_show: 'Did not come', cancelled: 'Cancel' };
/** Incoming bookings. Refreshes every 30 seconds. */
export default function Bookings() {
  const [status, setStatus] = useState(''); const [date, setDate] = useState(''); const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null); const [err, setErr] = useState('');
  const load = useCallback(() => api(`/bookings-admin/bookings?page=${page}&pageSize=25${status ? `&status=${status}` : ''}${date ? `&date=${date}` : ''}`).then((r) => { setData(r); setErr(''); }).catch((e) => setErr(e.message)), [status, date, page]);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  async function move(b: any, to: BookingStatus) {
    let reason: string | undefined;
    if (to === 'cancelled') { reason = prompt('Reason for cancelling (the customer will see it):')?.trim(); if (!reason) return; }
    try { await api(`/bookings-admin/bookings/${b.id}/status`, { body: { status: to, reason } }); load(); } catch (e: any) { alert(e.message); load(); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Bookings</h1>
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto" aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{Object.entries(BOOKING_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="input !w-auto" type="date" aria-label="Day" value={date} onChange={(e) => { setDate(e.target.value); setPage(1); }} />
        {date && <button className="btn-ghost" onClick={() => setDate('')}>All days</button>}
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">When</th><th className="th">Service</th><th className="th">Customer</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>
            {(data?.items ?? []).map((b) => (
              <tr key={b.id} className="border-t border-slate-200 align-top dark:border-slate-700">
                <td className="td whitespace-nowrap">{when(b.startsAt)}<div className="text-xs text-slate-500">{b.number}</div></td>
                <td className="td">{b.service.name}<div className="text-xs text-slate-500">{b.durationMin} min · {b.price ? formatMoney(b.price) : 'Free'}</div></td>
                <td className="td">{b.contactName || b.customer.name || '—'}<div className="text-xs text-slate-500"><a href={`tel:${b.customer.phone}`}>{b.customer.phone}</a></div>{b.note && <div className="text-xs">“{b.note}”</div>}</td>
                <td className="td">{BOOKING_STATUS_LABEL[b.status as BookingStatus]}{b.cancelReason && <div className="text-xs text-slate-500">{b.cancelReason}</div>}</td>
                <td className="td"><div className="flex flex-wrap justify-end gap-1">{BOOKING_TRANSITIONS[b.status as BookingStatus].map((to) => <button key={to} className={to === 'cancelled' || to === 'no_show' ? 'btn-ghost' : 'btn'} onClick={() => move(b, to)}>{NEXT_LABEL[to]}</button>)}</div></td>
              </tr>))}
            {data && data.items.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No bookings.</td></tr>}
          </tbody>
        </table>
      </div>
      {data && data.total > 25 && <div className="flex items-center gap-2 text-sm"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(data.total / 25)}</span><button className="btn-ghost" disabled={page * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
  );
}
