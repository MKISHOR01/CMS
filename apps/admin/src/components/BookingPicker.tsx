'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { BookableServiceDto, BookingDto, Slot, addDays, formatMoney } from '@cms/shared';
import { bookingsApi } from '@/lib/account-api';
import { useAccount } from './account/AccountProvider';
import Pic from './Pic';
type Svc = BookableServiceDto & { timezone: string; maxDaysAhead: number; today: string };
export const fmtWhen = (iso: string, tz: string) => new Intl.DateTimeFormat(undefined, { timeZone: tz, dateStyle: 'full', timeStyle: 'short' }).format(new Date(iso));
/** Pick a day, pick a time, confirm. Needs a signed-in visitor. */
export default function BookingPicker({ service: s }: { service: Svc }) {
  const { theme, customer, ready } = useAccount();
  const [date, setDate] = useState(addDays(s.today, 1));
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [picked, setPicked] = useState<Slot | null>(null);
  const [note, setNote] = useState('');
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<BookingDto | null>(null);
  useEffect(() => {
    let live = true; setSlots(null); setPicked(null); setErr('');
    bookingsApi<{ slots: Slot[] }>(`/services/${encodeURIComponent(s.id)}/slots?date=${date}`).then((r) => live && setSlots(r.slots)).catch((e) => live && (setSlots([]), setErr(e.message)));
    return () => { live = false; };
  }, [date, s.id]);
  async function confirm() {
    if (!picked) return;
    setBusy(true); setErr('');
    try { setDone(await bookingsApi<BookingDto>('', { body: { serviceId: s.id, startsAt: picked.startsAt, note: note.trim() || undefined } })); }
    catch (e: any) { setErr(e.message); setBusy(false); bookingsApi<{ slots: Slot[] }>(`/services/${encodeURIComponent(s.id)}/slots?date=${date}`).then((r) => { setSlots(r.slots); setPicked(null); }).catch(() => undefined); }
  }
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;
  if (done) return (
    <div style={{ maxWidth: 560, margin: '24px auto', ...box, textAlign: 'center' }} role="status">
      <div style={{ fontSize: 40 }}>✓</div>
      <h1 style={{ fontSize: 24, fontWeight: 800, margin: '4px 0' }}>{done.status === 'confirmed' ? 'You are booked' : 'Request received'}</h1>
      <p>{done.service.name}<br />{fmtWhen(done.startsAt, done.timezone)}</p>
      <p style={{ color: theme.mutedText, fontSize: 14 }}>{done.status === 'confirmed' ? `Reference ${done.number}` : `Reference ${done.number}. We will confirm it shortly.`}</p>
      <Link href="/my-bookings" style={{ color: theme.primary, fontWeight: 700 }}>See my bookings</Link>
    </div>
  );
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'grid', gap: 16 }}>
      <Link href="/book" style={{ color: theme.primary, fontSize: 14 }}>← All services</Link>
      <div style={box}>
        {s.image && <Pic src={s.image} alt={s.name} sizes="720px" style={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: theme.radius, marginBottom: 12, background: '#e2e8f0' }} />}
        <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>{s.name}</h1>
        <div style={{ color: theme.mutedText }}>{s.durationMin} minutes · {s.price ? formatMoney(s.price) : 'Free'}</div>
        {s.description && <p style={{ whiteSpace: 'pre-wrap' }}>{s.description}</p>}
      </div>
      <div style={box}>
        <label htmlFor="bk-date" style={{ fontWeight: 700 }}>Choose a day</label>
        <input id="bk-date" type="date" value={date} min={s.today} max={addDays(s.today, s.maxDaysAhead)} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ display: 'block', marginTop: 6, padding: '10px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text }} />
        <div style={{ fontWeight: 700, margin: '16px 0 6px' }}>Choose a time <span style={{ color: theme.mutedText, fontWeight: 400, fontSize: 13 }}>({s.timezone})</span></div>
        {slots === null ? <p style={{ color: theme.mutedText }}>Loading…</p> : slots.length === 0 ? <p style={{ color: theme.mutedText }}>No times are free on this day. Try another day.</p> : (
          <div role="radiogroup" aria-label="Available times" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {slots.map((x) => (
              <button key={x.startsAt} role="radio" aria-checked={picked?.startsAt === x.startsAt} onClick={() => setPicked(x)}
                style={{ padding: '8px 14px', borderRadius: 999, border: `1px solid ${theme.primary}`, background: picked?.startsAt === x.startsAt ? theme.primary : 'transparent', color: picked?.startsAt === x.startsAt ? '#fff' : theme.primary, cursor: 'pointer' }}>{x.label}</button>
            ))}
          </div>
        )}
      </div>
      {picked && (
        <div style={{ ...box, display: 'grid', gap: 10 }}>
          <div><b>{fmtWhen(picked.startsAt, s.timezone)}</b></div>
          {ready && !customer ? (
            <Link href={`/login?next=${encodeURIComponent(`/book/${s.slug}`)}`} style={{ padding: 12, borderRadius: theme.radius, background: theme.primary, color: '#fff', textAlign: 'center', fontWeight: 700, textDecoration: 'none' }}>Sign in to book</Link>
          ) : (
            <>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="Anything we should know? (optional)" aria-label="Note" style={{ padding: '10px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text }} />
              <button onClick={confirm} disabled={busy} style={{ padding: 12, borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', opacity: busy ? 0.6 : 1 }}>{busy ? 'Booking…' : 'Confirm booking'}</button>
            </>
          )}
        </div>
      )}
      {err && <p role="alert" style={{ color: '#b91c1c', margin: 0 }}>{err}</p>}
    </div>
  );
}
