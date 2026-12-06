'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ORDER_STATUS_LABEL, OrderStatus, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';

const TABS: { key: string; label: string; statuses: string }[] = [
  { key: 'new', label: 'New', statuses: 'placed' },
  { key: 'kitchen', label: 'In the kitchen', statuses: 'accepted,preparing' },
  { key: 'ready', label: 'Ready / on the way', statuses: 'ready,out_for_delivery' },
  { key: 'done', label: 'Finished (24h)', statuses: 'delivered,cancelled,rejected' },
];
/** The one forward step from each status, as the button the restaurant presses. */
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  accepted: { to: 'preparing', label: 'Start preparing' }, preparing: { to: 'ready', label: 'Mark ready' },
  ready: { to: 'out_for_delivery', label: 'Out for delivery' }, out_for_delivery: { to: 'delivered', label: 'Delivered, cash collected' },
};
const ago = (iso: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.floor(m / 60)} h ${m % 60} min ago`; };
const BADGE: Record<string, string> = { placed: 'bg-blue-100 text-blue-800', accepted: 'bg-indigo-100 text-indigo-800', preparing: 'bg-amber-100 text-amber-800', ready: 'bg-purple-100 text-purple-800', out_for_delivery: 'bg-cyan-100 text-cyan-800', delivered: 'bg-green-100 text-green-800', cancelled: 'bg-slate-200 text-slate-700', rejected: 'bg-red-100 text-red-800' };

export default function Orders() {
  const me = useMe();
  const [tab, setTab] = useState('new');
  const [rows, setRows] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [restaurantId, setRestaurantId] = useState('');
  const [sound, setSound] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [prep, setPrep] = useState<Record<string, number>>({});
  const known = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);

  const beep = useCallback(() => {
    const ctx = audio.current; if (!ctx) return;
    [0, 0.25, 0.5].forEach((t) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.15); });
  }, []);

  const load = useCallback(async () => {
    const t = TABS.find((x) => x.key === tab)!;
    const since = tab === 'done' ? `&since=${encodeURIComponent(new Date(Date.now() - 86400000).toISOString())}` : '';
    const rid = restaurantId ? `&restaurantId=${restaurantId}` : '';
    try {
      const [list, fresh] = await Promise.all([api(`/shop-admin/orders?status=${t.statuses}${since}${rid}&pageSize=60`), api(`/shop-admin/orders?status=placed${rid}&pageSize=60`)]);
      setRows(list.items); setErr('');
      const ids = new Set<string>(fresh.items.map((o: any) => o.id));
      // a "placed" order we have not seen before: alert the kitchen
      if (known.current && Array.from(ids).some((id) => !known.current!.has(id))) { beep(); document.title = '🔔 New order'; setTimeout(() => (document.title = 'CMS Admin'), 6000); }
      known.current = ids;
      setCounts((c) => ({ ...c, new: fresh.total }));
    } catch (e: any) { setErr(e.message); }
  }, [tab, restaurantId, beep]);

  useEffect(() => { load(); const id = setInterval(load, 8000); return () => clearInterval(id); }, [load]);
  useEffect(() => { if (me.role !== 'restaurant') api('/shop-admin/restaurants').then(setRestaurants).catch(() => undefined); }, [me.role]);

  async function move(o: any, to: OrderStatus, extra: Record<string, unknown> = {}) {
    setBusy(o.id); setErr('');
    try { await api(`/shop-admin/orders/${o.id}/status`, { body: { status: to, ...extra } }); await load(); } catch (e: any) { setErr(e.message); await load(); }
    setBusy(null);
  }
  const reject = (o: any, to: 'rejected' | 'cancelled') => {
    const reason = prompt(`Why is this order being ${to === 'rejected' ? 'rejected' : 'cancelled'}? The customer will see this.`);
    if (reason && reason.trim().length >= 3) move(o, to, { reason: reason.trim() }); else if (reason !== null) setErr('Please write a short reason (at least 3 letters).');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Orders</h1>
        <div className="flex items-center gap-2">
          {me.role !== 'restaurant' && (
            <select className="input !w-auto" value={restaurantId} onChange={(e) => { known.current = null; setRestaurantId(e.target.value); }}>
              <option value="">All restaurants</option>{restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          )}
          <button className={sound ? 'btn' : 'btn-ghost'} onClick={() => { if (!sound) { audio.current = new (window.AudioContext || (window as any).webkitAudioContext)(); beep(); } setSound(!sound); if (sound) audio.current = null; }}>
            {sound ? '🔔 Sound on' : '🔕 Turn sound on'}
          </button>
        </div>
      </div>
      <p className="text-sm text-slate-500">This page refreshes by itself every few seconds. Turn the sound on to hear a chime when a new order arrives (keep this tab open).</p>
      {err && <p className="text-sm text-red-600">{err}</p>}

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => <button key={t.key} className={tab === t.key ? 'btn' : 'btn-ghost'} onClick={() => setTab(t.key)}>{t.label}{t.key === 'new' && counts.new ? ` (${counts.new})` : ''}</button>)}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((o) => {
          const next = NEXT[o.status as OrderStatus];
          return (
            <div key={o.id} className={`card space-y-3 ${o.status === 'placed' ? 'border-blue-400' : ''}`}>
              <div className="flex items-start justify-between gap-2">
                <div><div className="font-semibold">{o.number}</div><div className="text-xs text-slate-500">{ago(o.placedAt)}{me.role !== 'restaurant' && ` · ${o.restaurant.name}`}</div></div>
                <span className={`rounded px-2 py-0.5 text-xs ${BADGE[o.status]}`}>{ORDER_STATUS_LABEL[o.status as OrderStatus]}</span>
              </div>
              <ul className="space-y-1 text-sm">
                {o.items.map((i: any, k: number) => (
                  <li key={k}><b>{i.qty} ×</b> {i.name}{i.choices.length > 0 && <span className="text-slate-500"> ({i.choices.map((c: any) => c.name).join(', ')})</span>}</li>
                ))}
              </ul>
              {o.note && <p className="rounded bg-amber-50 p-2 text-sm text-amber-900 dark:bg-slate-700 dark:text-amber-200">“{o.note}”</p>}
              <div className="rounded-lg bg-slate-50 p-2 text-sm dark:bg-slate-900">
                <div className="font-medium">{o.customer.name ?? 'Customer'} · <a className="underline" href={`tel:${o.customer.phone}`}>{o.customer.phone}</a></div>
                <div className="text-slate-500">{o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ''}{o.address.landmark ? ` (${o.address.landmark})` : ''}, {o.address.city} {o.address.pincode}</div>
              </div>
              <div className="flex items-center justify-between text-sm"><span>{o.paymentMethod === 'cod' ? (o.paymentStatus === 'paid' ? 'Cash collected' : 'Collect cash') : o.paymentMethod}</span><b>{formatMoney(o.total)}</b></div>
              {o.cancelReason && <p className="text-sm text-red-600">Reason: {o.cancelReason}</p>}

              <div className="flex flex-wrap items-center gap-2">
                {o.status === 'placed' && (
                  <>
                    <select className="input !w-auto" value={prep[o.id] ?? o.etaMinutes ?? 30} onChange={(e) => setPrep({ ...prep, [o.id]: Number(e.target.value) })}>
                      {[15, 20, 25, 30, 40, 50, 60].map((m) => <option key={m} value={m}>Ready in {m} min</option>)}
                    </select>
                    <button className="btn" disabled={busy === o.id} onClick={() => move(o, 'accepted', { etaMinutes: prep[o.id] ?? 30 })}>Accept</button>
                    <button className="btn-danger" disabled={busy === o.id} onClick={() => reject(o, 'rejected')}>Reject</button>
                  </>
                )}
                {next && <button className="btn" disabled={busy === o.id} onClick={() => (next.to === 'delivered' && !confirm(`Confirm the delivery and that ${formatMoney(o.total)} cash was collected?`) ? undefined : move(o, next.to))}>{next.label}</button>}
                {!['placed', 'delivered', 'cancelled', 'rejected'].includes(o.status) && <button className="btn-ghost text-red-600" disabled={busy === o.id} onClick={() => reject(o, 'cancelled')}>Cancel order</button>}
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <p className="text-sm text-slate-500">No orders here.</p>}
      </div>
    </div>
  );
}
