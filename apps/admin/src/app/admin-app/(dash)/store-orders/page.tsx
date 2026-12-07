'use client';
import { useCallback, useEffect, useState } from 'react';
import { STORE_STATUS_LABEL, STORE_TRANSITIONS, StoreOrderStatus, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
const NEXT: Partial<Record<StoreOrderStatus, string>> = { confirmed: 'Confirm', packed: 'Mark packed', shipped: 'Mark shipped', delivered: 'Mark delivered', cancelled: 'Cancel', rejected: 'Reject' };
/** Store orders. Refreshes every 30 seconds. Cancelling or rejecting puts the stock back. */
export default function StoreOrders() {
  const [status, setStatus] = useState(''); const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null); const [err, setErr] = useState(''); const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => api(`/store-admin/orders?page=${page}&pageSize=25${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`).then((r) => { setData(r); setErr(''); }).catch((e) => setErr(e.message)), [status, q, page]);
  useEffect(() => { load(); const t = setInterval(load, 30_000); return () => clearInterval(t); }, [load]);
  async function move(o: any, to: StoreOrderStatus) {
    const body: any = { status: to };
    if (to === 'cancelled' || to === 'rejected') { const r = prompt('Reason (the customer will see it):')?.trim(); if (!r) return; body.reason = r; }
    if (to === 'shipped') { body.carrier = prompt('Courier / carrier (optional):')?.trim() || undefined; body.trackingCode = prompt('Tracking number (optional):')?.trim() || undefined; }
    try { await api(`/store-admin/orders/${o.id}/status`, { body }); load(); } catch (e: any) { alert(e.message); load(); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Store orders</h1>
      <div className="flex flex-wrap gap-2">
        <select className="input !w-auto" aria-label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All statuses</option>{Object.entries(STORE_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="input !w-auto" placeholder="Order no. or phone" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
      </div>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <div className="space-y-3">
        {(data?.items ?? []).map((o) => (
          <div key={o.id} className="card space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><b>{o.number}</b> <span className="text-sm text-slate-500">{new Date(o.placedAt).toLocaleString()}</span></div>
              <div className="font-semibold">{STORE_STATUS_LABEL[o.status as StoreOrderStatus]} · {formatMoney(o.total)} · {o.paymentMethod === 'cod' ? (o.paymentStatus === 'paid' ? 'Cash received' : 'Cash on delivery') : o.paymentMethod}</div>
            </div>
            <div className="text-sm">{o.customer.name || '—'} · <a href={`tel:${o.customer.phone}`}>{o.customer.phone}</a></div>
            <button className="text-left text-sm text-slate-500 underline" onClick={() => setOpen(open === o.id ? null : o.id)}>{open === o.id ? 'Hide details' : `${o.items.reduce((n: number, i: any) => n + i.qty, 0)} item(s), details`}</button>
            {open === o.id && (
              <div className="space-y-1 text-sm">
                {o.items.map((i: any, k: number) => <div key={k} className="flex justify-between"><span>{i.qty} × {i.name}{i.choices.length > 0 && <span className="text-slate-500"> ({i.choices.map((c: any) => c.name).join(', ')})</span>}</span><span>{formatMoney(i.unit * i.qty)}</span></div>)}
                <div className="border-t border-slate-200 pt-1 text-slate-500 dark:border-slate-700">Items {formatMoney(o.subtotal)} · Shipping {formatMoney(o.shipping)} · Tax {formatMoney(o.tax)}</div>
                <div><b>Ship to:</b> {o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ''}{o.address.landmark ? ` (${o.address.landmark})` : ''}, {o.address.city} {o.address.pincode}{o.address.phone ? ` · ${o.address.phone}` : ''}</div>
                {o.note && <div><b>Note:</b> {o.note}</div>}
                {o.trackingCode && <div><b>Tracking:</b> {o.carrier} {o.trackingCode}</div>}
                {o.cancelReason && <div className="text-red-600">Reason: {o.cancelReason}</div>}
              </div>
            )}
            <div className="flex flex-wrap gap-2">{STORE_TRANSITIONS[o.status as StoreOrderStatus].map((to) => <button key={to} className={to === 'cancelled' || to === 'rejected' ? 'btn-ghost' : 'btn'} onClick={() => move(o, to)}>{NEXT[to]}</button>)}</div>
          </div>))}
        {data && data.items.length === 0 && <p className="text-sm text-slate-500">No orders.</p>}
      </div>
      {data && data.total > 25 && <div className="flex items-center gap-2 text-sm"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(data.total / 25)}</span><button className="btn-ghost" disabled={page * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
  );
}
