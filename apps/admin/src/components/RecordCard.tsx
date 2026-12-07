import Link from 'next/link';
import { PublicRecord, Theme } from '@cms/shared';
import Pic from './Pic';
/** One card of a custom collection. Opens the record's own page. */
export default function RecordCard({ model, r, theme }: { model: string; r: PublicRecord; theme: Theme }) {
  return (
    <Link href={`/d/${encodeURIComponent(model)}/${encodeURIComponent(r.slug)}`} className="cms-card cms-st" style={{ display: 'block', background: theme.surface, borderRadius: theme.radius, overflow: 'hidden', border: '1px solid #0001', color: theme.text, textDecoration: 'none' }}>
      {r.image && <div style={{ height: 160, background: '#e2e8f0' }}><Pic src={r.image} alt={r.title} sizes="(max-width: 768px) 50vw, 25vw" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>}
      <div style={{ padding: 12 }}>
        <b style={{ fontSize: 16 }}>{r.title}</b>
        {r.subtitle && <div style={{ color: theme.mutedText, fontSize: 13, marginTop: 2 }}>{r.subtitle}</div>}
      </div>
    </Link>
  );
}
