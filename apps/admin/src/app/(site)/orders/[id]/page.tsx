'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { ORDER_STATUS_LABEL, OrderDto, OrderStatus, formatMoney, isActiveOrder } from '@cms/shared';
import { useShop } from '@/components/shop/ShopProvider';
import { shopApi } from '@/lib/shop-api';
import Gate from '@/components/shop/Gate';

const STEPS: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered'];

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { theme, customer, ready, addLine, clearCart } = useShop();
  const [o, setO] = useState<OrderDto | null>(null);
  const [err, setErr] = useState('');
  const load = useCallback(() => shopApi<OrderDto>(`/orders/${id}`).then(setO).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { if (customer) load(); }, [customer, load]);
  // an order in progress refreshes by itself
  useEffect(() => { if (!o || !isActiveOrder(o.status)) return; const t = setInterval(load, 8000); return () => clearInterval(t); }, [o, load]);

  if (ready && !customer) return <Gate />;
  if (err) return <p role="alert" style={{ color: '#b91c1c' }}>{err}</p>;
  if (!o) return <p style={{ color: theme.mutedText }}>Loading…</p>;

  const done = ['cancelled', 'rejected'].includes(o.status);
  const at = (s: OrderStatus) => o.history.find((h) => h.status === s)?.at;
  const stepIdx = STEPS.indexOf(o.status);
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;

  async function cancel() {
    if (!confirm('Cancel this order?')) return;
    try { setO(await shopApi<OrderDto>(`/orders/${id}/cancel`, { method: 'POST', body: {} })); } catch (e: any) { setErr(e.message); }
  }
  function reorder() {
    clearCart();
    for (const i of o!.items) {
      const choices: Record<string, string[]> = {};
      for (const c of i.choices) (choices[c.group] ??= []).push(c.name);
      addLine({ id: o!.restaurant.id, slug: o!.restaurant.slug, name: o!.restaurant.name }, { itemId: i.itemId, name: i.name, isVeg: i.isVeg, qty: i.qty, unit: i.unit, choices, choiceText: i.choices.map((c) => c.name).join(', ') });
    }
    location.href = '/cart'; // the cart re-checks every price and availability with the restaurant
  }

  return (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'grid', gap: 16 }}>
      <div style={box}>
        <div style={{ color: theme.mutedText, fontSize: 13 }}>Order {o.number}</div>
        <h1 style={{ fontSize: 24, fontWeight: 800, margin: '2px 0 4px', color: done ? '#b91c1c' : o.status === 'delivered' ? '#15803d' : theme.text }}>{ORDER_STATUS_LABEL[o.status]}</h1>
        {isActiveOrder(o.status) && o.etaMinutes && <p style={{ margin: 0, color: theme.mutedText }}>Estimated time: about {o.etaMinutes} minutes from when it was accepted</p>}
        {o.cancelReason && <p style={{ margin: '6px 0 0', color: '#b91c1c' }}>Reason: {o.cancelReason}</p>}

        {!done && (
          <ol style={{ listStyle: 'none', padding: 0, margin: '16px 0 0', display: 'grid', gap: 10 }}>
            {STEPS.map((s, i) => {
              const reached = i <= stepIdx;
              return (
                <li key={s} style={{ display: 'flex', gap: 12, alignItems: 'center', opacity: reached ? 1 : 0.4 }}>
                  <span aria-hidden style={{ width: 22, height: 22, borderRadius: '50%', background: reached ? theme.primary : '#0002', color: '#fff', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{reached ? '✓' : ''}</span>
                  <span style={{ flex: 1, fontWeight: i === stepIdx ? 700 : 400 }}>{ORDER_STATUS_LABEL[s]}</span>
                  {at(s) && <span style={{ color: theme.mutedText, fontSize: 13 }}>{new Date(at(s)!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                </li>
              );
            })}
          </ol>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          {o.status === 'placed' && <button onClick={cancel} style={{ padding: '10px 18px', borderRadius: theme.radius, border: '1px solid #b91c1c', background: 'none', color: '#b91c1c', fontWeight: 700, cursor: 'pointer' }}>Cancel order</button>}
          {o.restaurant.phone && isActiveOrder(o.status) && <a href={`tel:${o.restaurant.phone}`} style={{ padding: '10px 18px', borderRadius: theme.radius, border: `1px solid ${theme.primary}`, color: theme.primary, fontWeight: 700, textDecoration: 'none' }}>Call restaurant</a>}
          {!isActiveOrder(o.status) && <button onClick={reorder} style={{ padding: '10px 18px', borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Order again</button>}
        </div>
      </div>

      <div style={box}>
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}><Link href={`/restaurant/${o.restaurant.slug}`} style={{ color: theme.text }}>{o.restaurant.name}</Link></h2>
        {o.items.map((i, k) => <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}><span>{i.qty} × {i.name}{i.choices.length > 0 && <span style={{ color: theme.mutedText, fontSize: 13 }}> ({i.choices.map((c) => c.name).join(', ')})</span>}</span><span>{formatMoney(i.unit * i.qty)}</span></div>)}
        <div style={{ borderTop: '1px solid #0002', marginTop: 8, paddingTop: 8, color: theme.mutedText, fontSize: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Item total</span><span>{formatMoney(o.subtotal)}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Delivery</span><span>{o.deliveryFee ? formatMoney(o.deliveryFee) : 'FREE'}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Taxes</span><span>{formatMoney(o.tax)}</span></div>
          {o.tip > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Tip</span><span>{formatMoney(o.tip)}</span></div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', color: theme.text, fontWeight: 800, fontSize: 17, marginTop: 4 }}><span>Total</span><span>{formatMoney(o.total)}</span></div>
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 14 }}>{o.paymentMethod === 'cod' ? (o.paymentStatus === 'paid' ? '✓ Paid in cash on delivery' : `Pay ${formatMoney(o.total)} in cash when it arrives`) : o.paymentMethod}</p>
      </div>

      <div style={box}>
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 6px' }}>Delivering to</h2>
        <div><b>{o.address.label}</b></div>
        <div style={{ color: theme.mutedText }}>{o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ''}{o.address.landmark ? ` (${o.address.landmark})` : ''}, {o.address.city} {o.address.pincode}</div>
        {o.note && <p style={{ margin: '8px 0 0', fontSize: 14 }}>Your note: “{o.note}”</p>}
      </div>
    </div>
  );
}
