'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { STORE_STATUS_LABEL, StoreOrderDto, formatMoney } from '@cms/shared';
import { useAccount } from '@/components/account/AccountProvider';
import Gate from '@/components/shop/Gate';
import { storeApi } from '@/lib/account-api';

export default function StoreOrders() {
  const { theme, customer, ready } = useAccount();
  const [orders, setOrders] = useState<StoreOrderDto[] | null>(null);
  useEffect(() => { if (customer) storeApi<StoreOrderDto[]>('/orders').then(setOrders).catch(() => setOrders([])); }, [customer]);
  if (ready && !customer) return <Gate />;
  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, fontWeight: 800 }}>My orders</h1>
      {orders === null ? <p style={{ color: theme.mutedText }}>Loading…</p> : orders.length === 0 ? (
        <p style={{ color: theme.mutedText }}>No orders yet. <Link href="/store" style={{ color: theme.primary, fontWeight: 700 }}>Start shopping</Link></p>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {orders.map((o) => (
            <Link key={o.id} href={`/store/orders/${o.id}`} style={{ display: 'block', background: theme.surface, border: '1px solid #0001', borderRadius: theme.radius, padding: 14, color: theme.text, textDecoration: 'none' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{o.number}</b><span style={{ color: o.status === 'delivered' ? '#15803d' : o.status === 'cancelled' || o.status === 'rejected' ? '#b91c1c' : theme.primary, fontWeight: 700 }}>{STORE_STATUS_LABEL[o.status]}</span></div>
              <div style={{ color: theme.mutedText, fontSize: 14, margin: '4px 0' }}>{o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: theme.mutedText }}><span>{new Date(o.placedAt).toLocaleDateString()}</span><b style={{ color: theme.text }}>{formatMoney(o.total)}</b></div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
