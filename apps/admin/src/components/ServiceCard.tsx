import Link from 'next/link';
import { BookableServiceDto, Theme, formatMoney } from '@cms/shared';
import Pic from './Pic';
/** One bookable service. Opens its booking page. */
export default function ServiceCard({ s, theme }: { s: BookableServiceDto; theme: Theme }) {
  return (
    <Link href={`/book/${encodeURIComponent(s.slug)}`} className="cms-card cms-st" style={{ display: 'block', background: theme.surface, borderRadius: theme.radius, overflow: 'hidden', border: '1px solid #0001', color: theme.text, textDecoration: 'none' }}>
      {s.image && <div style={{ height: 150, background: '#e2e8f0' }}><Pic src={s.image} alt={s.name} sizes="(max-width: 768px) 50vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>}
      <div style={{ padding: 12 }}>
        <b style={{ fontSize: 16 }}>{s.name}</b>
        <div style={{ color: theme.mutedText, fontSize: 13, marginTop: 2 }}>{s.durationMin} min · {s.price ? formatMoney(s.price) : 'Free'}</div>
      </div>
    </Link>
  );
}
