'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useShop } from './ShopProvider';

export interface FilterState { q?: string; cuisine?: string; veg?: string; minRating?: string; sort?: string; lat?: string; lng?: string }

/** Search box, quick filters, sorting and "near me". The page re-renders on the server with the new address. */
export default function Filters({ current, cuisines }: { current: FilterState; cuisines: { name: string }[] }) {
  const { theme, place, setPlace } = useShop();
  const router = useRouter();
  const [q, setQ] = useState(current.q ?? '');
  const [geoErr, setGeoErr] = useState('');
  const go = (patch: Partial<FilterState>) => {
    const next: Record<string, string | undefined> = { ...current, ...patch };
    const qs = Object.entries(next).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`).join('&');
    router.push(`/restaurants${qs ? `?${qs}` : ''}`);
  };
  // a position saved earlier is applied once, so delivery times and "too far" restaurants are right from the first view
  useEffect(() => { if (place && !current.lat) go({ lat: String(place.lat), lng: String(place.lng) }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  function near() {
    setGeoErr('');
    if (!navigator.geolocation) return setGeoErr('Your browser cannot share its location');
    navigator.geolocation.getCurrentPosition(
      (p) => { const pl = { lat: Number(p.coords.latitude.toFixed(5)), lng: Number(p.coords.longitude.toFixed(5)) }; setPlace(pl); go({ lat: String(pl.lat), lng: String(pl.lng) }); },
      () => setGeoErr('We could not get your location. You can still browse everything.'),
      { timeout: 8000 },
    );
  }
  const chip = (on: boolean) => ({ padding: '6px 14px', borderRadius: 999, border: `1px solid ${on ? theme.primary : '#0003'}`, background: on ? theme.primary : theme.surface, color: on ? '#fff' : theme.text, fontSize: 14, cursor: 'pointer' }) as const;
  return (
    <div style={{ display: 'grid', gap: 12, marginBottom: 16 }}>
      <form onSubmit={(e) => { e.preventDefault(); go({ q: q.trim() || undefined }); }} style={{ display: 'flex', gap: 8 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for restaurants or cuisines" aria-label="Search" style={{ flex: 1, padding: '12px 14px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.surface, color: theme.text, fontSize: 16 }} />
        <button style={{ padding: '0 20px', borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Search</button>
      </form>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <button style={chip(current.veg === '1')} onClick={() => go({ veg: current.veg === '1' ? undefined : '1' })}>Pure veg</button>
        <button style={chip(current.minRating === '4')} onClick={() => go({ minRating: current.minRating === '4' ? undefined : '4' })}>Rating 4.0+</button>
        <button style={chip(!!current.lat)} onClick={() => (current.lat ? (setPlace(null), go({ lat: undefined, lng: undefined })) : near())}>{current.lat ? '📍 Near me ✕' : '📍 Near me'}</button>
        <select aria-label="Sort" value={current.sort ?? 'rating'} onChange={(e) => go({ sort: e.target.value })} style={{ padding: '6px 10px', borderRadius: 999, border: '1px solid #0003', background: theme.surface, color: theme.text }}>
          <option value="rating">Top rated</option><option value="fastest">Fastest delivery</option><option value="cheapest">Cost: low to high</option><option value="newest">Newest</option>
        </select>
        {current.cuisine && <button style={chip(true)} onClick={() => go({ cuisine: undefined })}>{current.cuisine} ✕</button>}
      </div>
      {cuisines.length > 0 && !current.cuisine && (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>{cuisines.map((c) => <button key={c.name} style={{ ...chip(false), whiteSpace: 'nowrap' }} onClick={() => go({ cuisine: c.name })}>{c.name}</button>)}</div>
      )}
      {geoErr && <p style={{ color: '#b45309', fontSize: 13, margin: 0 }}>{geoErr}</p>}
    </div>
  );
}
