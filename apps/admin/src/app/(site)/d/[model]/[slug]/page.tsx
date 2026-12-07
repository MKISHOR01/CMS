import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PublicRecord, RecordFieldDef } from '@cms/shared';
import Pic from '@/components/Pic';
import { safeUrl } from '@/lib/links';
import { getConfig, getData } from '@/lib/site';
interface One { model: { key: string; name: string; pluralName: string; fields: RecordFieldDef[]; titleField: string; imageField: string | null }; item: PublicRecord }
type Props = { params: { model: string; slug: string } };
const load = (p: Props) => getData<One>(`/${encodeURIComponent(p.params.model)}/${encodeURIComponent(p.params.slug)}`);
export async function generateMetadata(p: Props): Promise<Metadata> {
  const d = await load(p);
  return d ? { title: d.item.title, description: d.item.subtitle ?? undefined } : { title: 'Not found' };
}
export default async function RecordPage(p: Props) {
  const [d, config] = await Promise.all([load(p), getConfig()]);
  if (!d) notFound();
  const theme = config.theme; const { model, item } = d;
  const shown = model.fields.filter((f) => f.name !== model.titleField && f.name !== model.imageField && item.data[f.name] !== null && item.data[f.name] !== undefined && item.data[f.name] !== '');
  return (
    <article style={{ maxWidth: 760, margin: '0 auto' }}>
      <Link href={`/d/${encodeURIComponent(model.key)}`} style={{ color: theme.primary, fontSize: 14 }}>← {model.pluralName}</Link>
      <h1 style={{ fontSize: 30, fontWeight: 800, margin: '8px 0 12px' }}>{item.title}</h1>
      {item.image && <Pic src={item.image} alt={item.title} sizes="(max-width: 800px) 100vw, 760px" style={{ width: '100%', maxHeight: 420, objectFit: 'cover', borderRadius: theme.radius, background: '#e2e8f0' }} />}
      <dl style={{ display: 'grid', gap: 14, marginTop: 16 }}>
        {shown.map((f) => {
          const v = item.data[f.name];
          return (
            <div key={f.name}>
              <dt style={{ color: theme.mutedText, fontSize: 13 }}>{f.label}</dt>
              <dd style={{ margin: 0, whiteSpace: f.type === 'textarea' ? 'pre-wrap' : undefined }}>
                {f.type === 'boolean' ? (v ? 'Yes' : 'No')
                  : f.type === 'url' && safeUrl(String(v)) ? <a href={safeUrl(String(v))!} rel="noopener noreferrer nofollow" style={{ color: theme.primary }}>{String(v)}</a>
                  : f.type === 'email' ? <a href={`mailto:${String(v)}`} style={{ color: theme.primary }}>{String(v)}</a>
                  : f.type === 'image' ? <Pic src={String(v)} alt={f.label} sizes="400px" style={{ maxWidth: 400, width: '100%', borderRadius: theme.radius }} />
                  : String(v)}
              </dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
