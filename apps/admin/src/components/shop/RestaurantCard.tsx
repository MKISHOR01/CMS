import Link from 'next/link';
import { RestaurantCard as Card, Theme, formatMoney } from '@cms/shared';
import Pic from '../Pic';

/** One restaurant tile. Used by the listing page and by the "Restaurants" section of any CMS page. */
export default function RestaurantCard({ r, theme }: { r: Card; theme: Theme }) {
  return (
    <Link href={`/restaurant/${r.slug}`} className="cms-card cms-st" style={{ display: 'block', background: theme.surface, borderRadius: theme.radius, overflow: 'hidden', border: '1px solid #0001', color: theme.text, textDecoration: 'none', opacity: r.open ? 1 : 0.7 }}>
      <div style={{ position: 'relative', height: 150, background: '#e2e8f0' }}>
        {r.image && <Pic src={r.image} alt={r.name} sizes="(max-width: 768px) 50vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover', filter: r.open ? undefined : 'grayscale(1)' }} />}
        {!r.open && <span style={{ position: 'absolute', left: 8, top: 8, background: '#000a', color: '#fff', fontSize: 12, padding: '2px 8px', borderRadius: 999 }}>Closed now</span>}
        {r.isVeg && <span title="Pure veg" style={{ position: 'absolute', right: 8, top: 8, background: '#fff', borderRadius: 4, padding: '2px 6px', fontSize: 11, color: '#15803d', fontWeight: 700 }}>PURE VEG</span>}
      </div>
      <div style={{ padding: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline' }}>
          <b style={{ fontSize: 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</b>
          {r.ratingCount > 0 && <span style={{ background: r.rating >= 4 ? '#15803d' : '#ca8a04', color: '#fff', fontSize: 12, fontWeight: 700, padding: '1px 6px', borderRadius: 6 }}>★ {r.rating.toFixed(1)}</span>}
        </div>
        <div style={{ color: theme.mutedText, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.cuisines.join(', ')}</div>
        <div style={{ color: theme.mutedText, fontSize: 12, marginTop: 4 }}>{r.etaMinutes} mins · {formatMoney(r.costForTwo)} for two{r.distanceKm != null ? ` · ${r.distanceKm} km` : ''}</div>
      </div>
    </Link>
  );
}
