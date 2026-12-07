import type { Metadata } from 'next';
import Link from 'next/link';
import { ProductCard as Card } from '@cms/shared';
import ProductCard from '@/components/ProductCard';
import { getConfig, getStore } from '@/lib/site';
export const metadata: Metadata = { title: 'Store' };
type SP = { q?: string; category?: string; sort?: string; page?: string };
const SORTS: [string, string][] = [['featured', 'Featured'], ['newest', 'Newest'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low']];
export default async function Store({ searchParams: sp }: { searchParams: SP }) {
  const qs = new URLSearchParams({ pageSize: '24', ...(sp.q ? { q: sp.q.slice(0, 80) } : {}), ...(sp.category ? { category: sp.category.slice(0, 80) } : {}), ...(sp.sort ? { sort: sp.sort.slice(0, 20) } : {}), page: (sp.page ?? '1').slice(0, 5) });
  const [config, cats, data] = await Promise.all([getConfig(), getStore<{ slug: string; name: string; count: number }[]>('/categories'), getStore<{ items: Card[]; total: number; page: number; pageSize: number }>(`/products?${qs}`)]);
  const theme = config.theme;
  const href = (over: Partial<SP>) => `/store?${new URLSearchParams(Object.entries({ ...sp, page: undefined, ...over }).filter(([, v]) => v) as [string, string][])}`;
  const pill = (on: boolean) => ({ padding: '6px 14px', borderRadius: 999, border: `1px solid ${theme.primary}`, background: on ? theme.primary : 'transparent', color: on ? '#fff' : theme.primary, textDecoration: 'none', fontSize: 14 } as const);
  const pages = data ? Math.ceil(data.total / data.pageSize) : 0;
  return (
    <div>
      <h1 style={{ fontSize: 28, fontWeight: 800, margin: '8px 0 12px' }}>{sp.category ? (cats?.find((c) => c.slug === sp.category)?.name ?? 'Store') : 'Store'}</h1>
      <form action="/store" style={{ marginBottom: 12 }}>
        {sp.category && <input type="hidden" name="category" value={sp.category.slice(0, 80)} />}
        <input name="q" defaultValue={sp.q ?? ''} placeholder="Search products" aria-label="Search products" maxLength={80} style={{ padding: '8px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text, width: '100%', maxWidth: 360 }} />
      </form>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <Link href={href({ category: undefined })} style={pill(!sp.category)}>All</Link>
        {(cats ?? []).map((c) => <Link key={c.slug} href={href({ category: c.slug })} style={pill(sp.category === c.slug)}>{c.name} ({c.count})</Link>)}
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16, fontSize: 14, color: theme.mutedText }}>Sort: {SORTS.map(([k, l]) => <Link key={k} href={href({ sort: k })} style={{ color: (sp.sort ?? 'featured') === k ? theme.primary : theme.mutedText, fontWeight: (sp.sort ?? 'featured') === k ? 700 : 400 }}>{l}</Link>)}</div>
      {!data ? <p style={{ color: theme.mutedText }}>The store is not available right now.</p>
        : data.items.length === 0 ? <p style={{ color: theme.mutedText }}>Nothing found.</p>
        : <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>{data.items.map((p) => <ProductCard key={p.id} p={p} theme={theme} />)}</div>}
      {pages > 1 && data && (
        <nav aria-label="Pages" style={{ display: 'flex', gap: 12, marginTop: 20, alignItems: 'center' }}>
          {data.page > 1 && <Link href={href({ page: String(data.page - 1) })} style={{ color: theme.primary }}>← Previous</Link>}
          <span style={{ color: theme.mutedText }}>Page {data.page} of {pages}</span>
          {data.page < pages && <Link href={href({ page: String(data.page + 1) })} style={{ color: theme.primary }}>Next →</Link>}
        </nav>
      )}
    </div>
  );
}
