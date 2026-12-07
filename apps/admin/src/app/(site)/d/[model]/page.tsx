import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicRecord } from '@cms/shared';
import RecordCard from '@/components/RecordCard';
import { getConfig, getData } from '@/lib/site';
interface List { model: { key: string; name: string; pluralName: string; description: string | null }; items: PublicRecord[]; total: number; page: number; pageSize: number }
type Props = { params: { model: string }; searchParams: { q?: string; page?: string } };
const load = (p: Props) => getData<List>(`/${encodeURIComponent(p.params.model)}?pageSize=24&page=${encodeURIComponent((p.searchParams.page ?? '1').slice(0, 5))}${p.searchParams.q ? `&q=${encodeURIComponent(p.searchParams.q.slice(0, 80))}` : ''}`);
export async function generateMetadata(p: Props): Promise<Metadata> {
  const d = await load(p);
  return d ? { title: d.model.pluralName, description: d.model.description ?? undefined } : { title: 'Not found' };
}
export default async function Collection(p: Props) {
  const [d, config] = await Promise.all([load(p), getConfig()]);
  if (!d) notFound();
  const theme = config.theme; const page = d.page; const pages = Math.ceil(d.total / d.pageSize);
  const href = (n: number) => `/d/${encodeURIComponent(d.model.key)}?${new URLSearchParams({ ...(p.searchParams.q ? { q: p.searchParams.q.slice(0, 80) } : {}), page: String(n) })}`;
  return (
    <div>
      <h1 style={{ fontSize: 28, fontWeight: 800, margin: '8px 0' }}>{d.model.pluralName}</h1>
      {d.model.description && <p style={{ color: theme.mutedText }}>{d.model.description}</p>}
      <form action={`/d/${encodeURIComponent(d.model.key)}`} style={{ margin: '12px 0' }}>
        <input name="q" defaultValue={p.searchParams.q ?? ''} placeholder="Search" aria-label="Search" maxLength={80} style={{ padding: '8px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text, width: '100%', maxWidth: 360 }} />
      </form>
      {d.items.length === 0 ? <p style={{ color: theme.mutedText }}>Nothing found.</p> : (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>
          {d.items.map((r) => <RecordCard key={r.id} model={d.model.key} r={r} theme={theme} />)}
        </div>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" style={{ display: 'flex', gap: 12, marginTop: 20, alignItems: 'center' }}>
          {page > 1 && <Link href={href(page - 1)} style={{ color: theme.primary }}>← Previous</Link>}
          <span style={{ color: theme.mutedText }}>Page {page} of {pages}</span>
          {page < pages && <Link href={href(page + 1)} style={{ color: theme.primary }}>Next →</Link>}
        </nav>
      )}
    </div>
  );
}
