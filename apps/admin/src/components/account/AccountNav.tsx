'use client';
import Link from 'next/link';
import { useAccount } from './AccountProvider';
/** Sign-in / account links for sites that do not have the shop's own header links. */
export default function AccountNav({ color, bookings }: { color?: string; bookings?: boolean }) {
  const { customer } = useAccount();
  const link = { color, textDecoration: 'none' } as const;
  return (
    <>
      {bookings && customer && <Link href="/my-bookings" style={link}>My bookings</Link>}
      <Link href={customer ? '/account' : '/login'} style={link}>{customer ? (customer.name?.split(' ')[0] ?? 'Account') : 'Sign in'}</Link>
    </>
  );
}
