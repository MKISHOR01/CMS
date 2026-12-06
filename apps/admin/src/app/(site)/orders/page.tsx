'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ORDER_STATUS_LABEL, OrderDto, formatMoney, isActiveOrder } from '@cms/shared';
import { useShop } from '@/components/shop/ShopProvider';
import { shopApi } from '@/lib/shop-api';
import Gate from '@/components/shop/Gate';

export default function Orders() {
  const { theme, customer, ready } = useShop();
  const [orders, setOrders] = useState<OrderDto[] | null>(null);
  useEffect(() => { if (customer) shopApi<OrderDto[]>('/orders').then(setOrders).catch(() => setOrders([])); }, [customer]);
  if (ready && !customer) return <Gate />;
  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, fontWeight: 800 }}>Your orders</h1>
      {orders === null ? <p style={{ color: theme.mutedText }}>Loading…</p> : orders.length === 0 ? (
        <p style={{ color: theme.mutedText }}>You have not ordered yet. <Link href="/restaurants" style={{ color: theme.primary, fontWeight: 700 }}>Find something delicious</Link></p>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {orders.map((o) => (
            <Link key={o.id} href={`/orders/${o.id}`} className="cms-card" style={{ display: 'block', background: theme.surface, border: '1px solid #0001', borderRadius: theme.radius, padding: 14, color: theme.text, textDecoration: 'none' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{o.restaurant.name}</b><span style={{ color: isActiveOrder(o.status) ? theme.primary : o.status === 'delivered' ? '#15803d' : '#b91c1c', fontWeight: 700, fontSize: 14 }}>{ORDER_STATUS_LABEL[o.status]}</span></div>
              <div style={{ color: theme.mutedText, fontSize: 14, margin: '4px 0' }}>{o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: theme.mutedText }}><span>{o.number} · {new Date(o.placedAt).toLocaleString()}</span><b style={{ color: theme.text }}>{formatMoney(o.total)}</b></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
