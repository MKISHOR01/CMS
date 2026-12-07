import Link from 'next/link';
import { ProductCard as Card, Theme, formatMoney } from '@cms/shared';
import Pic from './Pic';
/** One product tile. Opens the product page. */
export default function ProductCard({ p, theme }: { p: Card; theme: Theme }) {
  return (
    <Link href={`/store/${encodeURIComponent(p.slug)}`} className="cms-card cms-st" style={{ display: 'block', background: theme.surface, borderRadius: theme.radius, overflow: 'hidden', border: '1px solid #0001', color: theme.text, textDecoration: 'none', opacity: p.inStock ? 1 : 0.65 }}>
      <div style={{ position: 'relative', height: 180, background: '#e2e8f0' }}>
        {p.image && <Pic src={p.image} alt={p.name} sizes="(max-width: 768px) 50vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
        {!p.inStock && <span style={{ position: 'absolute', left: 8, top: 8, background: '#000a', color: '#fff', fontSize: 12, padding: '2px 8px', borderRadius: 999 }}>Sold out</span>}
      </div>
      <div style={{ padding: 12 }}>
        <b style={{ fontSize: 15 }}>{p.name}</b>
        <div style={{ marginTop: 4 }}>
          <b>{p.hasOptions ? 'From ' : ''}{formatMoney(p.price)}</b>
          {p.comparePrice && <span style={{ marginLeft: 8, color: theme.mutedText, textDecoration: 'line-through', fontSize: 13 }}>{formatMoney(p.comparePrice)}</span>}
        </div>
      </div>
    </Link>
  );
}
