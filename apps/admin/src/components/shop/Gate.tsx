'use client';
import Link from 'next/link';
import { useAccount } from '../account/AccountProvider';
/** Shown on customer-only pages when nobody is signed in. */
export default function Gate() {
  const { theme } = useAccount();
  return <div style={{ textAlign: 'center', padding: '60px 0' }}><h1 style={{ fontSize: 24, fontWeight: 800 }}>Please sign in</h1><p style={{ color: theme.mutedText }}>Sign in to see this page.</p><Link href="/login" style={{ display: 'inline-block', padding: '12px 24px', borderRadius: theme.radius, background: theme.primary, color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Sign in</Link></div>;
}
