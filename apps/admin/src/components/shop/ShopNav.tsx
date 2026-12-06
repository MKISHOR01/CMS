'use client';
import Link from 'next/link';
import { useShop } from './ShopProvider';

/** Search, cart and account links shown in the website header while the shop is on. */
export default function ShopNav({ color }: { color?: string }) {
  const { count, customer, theme } = useShop();
  const link = { color, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 } as const;
  return (
    <>
      <Link href="/restaurants" style={link}>Search</Link>
      <Link href="/cart" style={link} aria-label={`Cart, ${count} items`}>
        Cart
        {count > 0 && <span style={{ background: theme.primary, color: '#fff', borderRadius: 999, minWidth: 20, height: 20, padding: '0 6px', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{count}</span>}
      </Link>
      {customer && <Link href="/orders" style={link}>Orders</Link>}
      <Link href={customer ? '/account' : '/login'} style={link}>{customer ? (customer.name?.split(' ')[0] ?? 'Account') : 'Sign in'}</Link>
    </>
  );
}
