'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BOOKING_STATUS_LABEL, BookingDto, formatMoney } from '@cms/shared';
import { useAccount } from '@/components/account/AccountProvider';
import Gate from '@/components/shop/Gate';
import { fmtWhen } from '@/components/BookingPicker';
import { bookingsApi } from '@/lib/account-api';
export default function MyBookings() {
  const { theme, customer, ready } = useAccount();
  const [rows, setRows] = useState<BookingDto[] | null>(null); const [err, setErr] = useState('');
  const load = useCallback(() => bookingsApi<BookingDto[]>('/mine').then(setRows).catch((e) => setErr(e.message)), []);
  useEffect(() => { if (customer) load(); }, [customer, load]);
  if (ready && !customer) return <Gate />;
  async function cancel(b: BookingDto) {
    if (!confirm(`Cancel ${b.service.name} on ${fmtWhen(b.startsAt, b.timezone)}?`)) return;
    try { await bookingsApi(`/${b.id}/cancel`, { body: {} }); load(); } catch (e: any) { setErr(e.message); }
  }
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 14 } as const;
  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1 style={{ fontSize: 26, fontWeight: 800 }}>My bookings</h1>
      {err && <p role="alert" style={{ color: '#b91c1c' }}>{err}</p>}
      {rows === null ? <p style={{ color: theme.mutedText }}>Loading…</p> : rows.length === 0 ? <p style={{ color: theme.mutedText }}>No bookings yet. <Link href="/book" style={{ color: theme.primary, fontWeight: 700 }}>Book a service</Link></p> : (
        <div style={{ display: 'grid', gap: 12 }}>
          {rows.map((b) => (
            <div key={b.id} style={box}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><b>{b.service.name}</b><span style={{ color: b.status === 'cancelled' || b.status === 'no_show' ? '#b91c1c' : b.status === 'confirmed' ? '#15803d' : theme.mutedText, fontWeight: 700 }}>{BOOKING_STATUS_LABEL[b.status]}</span></div>
              <div>{fmtWhen(b.startsAt, b.timezone)}</div>
              <div style={{ color: theme.mutedText, fontSize: 13 }}>{b.number} · {b.durationMin} min · {b.price ? formatMoney(b.price) : 'Free'}</div>
              {b.cancelReason && <div style={{ color: '#b91c1c', fontSize: 14 }}>Reason: {b.cancelReason}</div>}
              {b.canCancel && <button onClick={() => cancel(b)} style={{ marginTop: 8, padding: '8px 16px', borderRadius: theme.radius, border: '1px solid #b91c1c', background: 'none', color: '#b91c1c', cursor: 'pointer' }}>Cancel booking</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
