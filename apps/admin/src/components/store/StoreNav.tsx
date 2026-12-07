'use client';
import Link from 'next/link';
import { useAccount } from '../account/AccountProvider';
import { useStore } from './StoreProvider';
export default function StoreNav({ color }: { color?: string }) {
  const { count } = useStore(); const { customer, theme } = useAccount();
  const link = { color, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 } as const;
  return (
    <>
      <Link href="/store" style={link}>Store</Link>
      <Link href="/store/cart" style={link} aria-label={`Cart, ${count} items`}>
        Cart{count > 0 && <span style={{ background: theme?.primary ?? '#4f46e5', color: '#fff', borderRadius: 999, minWidth: 20, height: 20, padding: '0 6px', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{count}</span>}
      </Link>
      {customer && <Link href="/store/orders" style={link}>My orders</Link>}
    </>
  );
}
