'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { STORE_STATUS_LABEL, StoreOrderDto, StoreOrderStatus, formatMoney, isOpenStoreOrder } from '@cms/shared';
import { useAccount } from '@/components/account/AccountProvider';
import Gate from '@/components/shop/Gate';
import { storeApi } from '@/lib/account-api';

const STEPS: StoreOrderStatus[] = ['placed', 'confirmed', 'packed', 'shipped', 'delivered'];

export default function StoreOrderPage() {
  const { id } = useParams<{ id: string }>();
  const { theme, customer, ready } = useAccount();
  const [o, setO] = useState<StoreOrderDto | null>(null); const [err, setErr] = useState('');
  const load = useCallback(() => storeApi<StoreOrderDto>(`/orders/${id}`).then(setO).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { if (customer) load(); }, [customer, load]);
  useEffect(() => { if (!o || !isOpenStoreOrder(o.status)) return; const t = setInterval(load, 15000); return () => clearInterval(t); }, [o, load]);
  if (ready && !customer) return <Gate />;
  if (err) return <p role="alert" style={{ color: '#b91c1c' }}>{err}</p>;
  if (!o) return <p style={{ color: theme.mutedText }}>Loading…</p>;
  const closed = o.status === 'cancelled' || o.status === 'rejected';
  const idx = STEPS.indexOf(o.status);
  const at = (s: StoreOrderStatus) => o.history.find((h) => h.status === s)?.at;
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;
  async function cancel() {
    if (!confirm('Cancel this order?')) return;
    try { setO(await storeApi<StoreOrderDto>(`/orders/${id}/cancel`, { body: {} })); } catch (e: any) { setErr(e.message); }
  }
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'grid', gap: 16 }}>
      <div style={box}>
        <div style={{ color: theme.mutedText, fontSize: 13 }}>Order {o.number}</div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: '2px 0 4px', color: closed ? '#b91c1c' : o.status === 'delivered' ? '#15803d' : theme.text }}>{STORE_STATUS_LABEL[o.status]}</h1>
        {o.cancelReason && <p style={{ margin: 0, color: '#b91c1c' }}>Reason: {o.cancelReason}</p>}
        {o.trackingCode && <p style={{ margin: '4px 0 0' }}>Tracking: <b>{o.carrier} {o.trackingCode}</b></p>}
        {!closed && (
          <ol style={{ listStyle: 'none', padding: 0, margin: '16px 0 0', display: 'grid', gap: 10 }}>
            {STEPS.map((s, i) => (
              <li key={s} style={{ display: 'flex', gap: 12, alignItems: 'center', opacity: i <= idx ? 1 : 0.4 }}>
                <span aria-hidden style={{ width: 22, height: 22, borderRadius: '50%', background: i <= idx ? theme.primary : '#0002', color: '#fff', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i <= idx ? '✓' : ''}</span>
                <span style={{ flex: 1, fontWeight: i === idx ? 700 : 400 }}>{STORE_STATUS_LABEL[s]}</span>
                {at(s) && <span style={{ color: theme.mutedText, fontSize: 13 }}>{new Date(at(s)!).toLocaleDateString([], { day: 'numeric', month: 'short' })}</span>}
              </li>
            ))}
          </ol>
        )}
        {o.status === 'placed' && <button onClick={cancel} style={{ marginTop: 16, padding: '10px 18px', borderRadius: theme.radius, border: '1px solid #b91c1c', background: 'none', color: '#b91c1c', fontWeight: 700, cursor: 'pointer' }}>Cancel order</button>}
      </div>
      <div style={box}>
        {o.items.map((i, k) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}><span>{i.qty} × {i.name}{i.choices.length > 0 && <span style={{ color: theme.mutedText, fontSize: 13 }}> ({i.choices.map((c) => c.name).join(', ')})</span>}</span><span>{formatMoney(i.unit * i.qty)}</span></div>)}
        <div style={{ borderTop: '1px solid #0002', marginTop: 8, paddingTop: 8, color: theme.mutedText, fontSize: 14, display: 'grid', gap: 2 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Items</span><span>{formatMoney(o.subtotal)}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Shipping</span><span>{o.shipping ? formatMoney(o.shipping) : 'FREE'}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tax</span><span>{formatMoney(o.tax)}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: theme.text, fontWeight: 800, fontSize: 17 }}><span>Total</span><span>{formatMoney(o.total)}</span></div>
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 14 }}>{o.paymentMethod === 'cod' ? (o.paymentStatus === 'paid' ? '✓ Paid in cash on delivery' : `Pay ${formatMoney(o.total)} in cash when it arrives`) : o.paymentMethod}</p>
      </div>
      <div style={box}>
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 6px' }}>Shipping to</h2>
        <div><b>{o.address.label}</b></div>
        <div style={{ color: theme.mutedText }}>{o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ''}{o.address.landmark ? ` (${o.address.landmark})` : ''}, {o.address.city} {o.address.pincode}</div>
        {o.note && <p style={{ margin: '8px 0 0', fontSize: 14 }}>Your note: “{o.note}”</p>}
      </div>
      <Link href="/store" style={{ color: theme.primary, fontWeight: 700 }}>Continue shopping</Link>
    </div>
  );
}
