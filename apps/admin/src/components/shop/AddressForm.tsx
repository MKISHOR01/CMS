'use client';
import { useState } from 'react';
import { AddressDto } from '@cms/shared';
import { shopApi } from '@/lib/shop-api';
import { useShop } from './ShopProvider';

/** New delivery address. "Use my location" fills in coordinates so the delivery fee and range are exact. */
export default function AddressForm({ onSaved, onCancel }: { onSaved: (a: AddressDto) => void; onCancel?: () => void }) {
  const { theme, place } = useShop();
  const [f, setF] = useState({ label: 'Home', line1: '', line2: '', landmark: '', city: '', pincode: '' });
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(place ? { lat: place.lat, lng: place.lng } : null);
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const input = { width: '100%', padding: '10px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text } as const;

  function locate() {
    setErr('');
    if (!navigator.geolocation) return setErr('Your browser cannot share its location');
    navigator.geolocation.getCurrentPosition((p) => setPos({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }), () => setErr('We could not get your location. You can still save the address.'), { timeout: 8000 });
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const body = { ...f, line2: f.line2 || undefined, landmark: f.landmark || undefined, ...(pos ?? {}) };
      onSaved(await shopApi<AddressDto>('/addresses', { body }));
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <form onSubmit={save} style={{ display: 'grid', gap: 8, marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 8 }}>{['Home', 'Work', 'Other'].map((l) => <button type="button" key={l} onClick={() => setF({ ...f, label: l })} style={{ padding: '4px 14px', borderRadius: 999, border: `1px solid ${f.label === l ? theme.primary : '#0003'}`, background: f.label === l ? theme.primary : 'transparent', color: f.label === l ? '#fff' : theme.text, cursor: 'pointer' }}>{l}</button>)}</div>
      <input style={input} placeholder="Flat / house no, building, street" value={f.line1} onChange={(e) => setF({ ...f, line1: e.target.value })} required minLength={3} />
      <input style={input} placeholder="Area (optional)" value={f.line2} onChange={(e) => setF({ ...f, line2: e.target.value })} />
      <input style={input} placeholder="Landmark (optional)" value={f.landmark} onChange={(e) => setF({ ...f, landmark: e.target.value })} />
      <div style={{ display: 'flex', gap: 8 }}>
        <input style={input} placeholder="City" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} required />
        <input style={input} placeholder="Pincode" inputMode="numeric" maxLength={6} value={f.pincode} onChange={(e) => setF({ ...f, pincode: e.target.value.replace(/\D/g, '') })} required pattern="\d{6}" />
      </div>
      <button type="button" onClick={locate} style={{ background: 'none', border: `1px dashed ${theme.primary}`, color: theme.primary, padding: 8, borderRadius: theme.radius, cursor: 'pointer' }}>{pos ? '📍 Location saved. Tap to update' : '📍 Use my current location (recommended)'}</button>
      {err && <p role="alert" style={{ color: '#b91c1c', margin: 0, fontSize: 14 }}>{err}</p>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button disabled={busy} style={{ flex: 1, padding: 10, borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Save address</button>
        {onCancel && <button type="button" onClick={onCancel} style={{ padding: '10px 16px', borderRadius: theme.radius, border: '1px solid #0003', background: 'none', color: theme.text, cursor: 'pointer' }}>Cancel</button>}
      </div>
    </form>
  );
}
