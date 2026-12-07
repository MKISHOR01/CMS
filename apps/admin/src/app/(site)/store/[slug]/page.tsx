import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProductDetail } from '@cms/shared';
import ProductView from '@/components/store/ProductView';
import { getStore } from '@/lib/site';
type Props = { params: { slug: string } };
const load = (p: Props) => getStore<ProductDetail>(`/products/${encodeURIComponent(p.params.slug)}`);
export async function generateMetadata(p: Props): Promise<Metadata> {
  const d = await load(p);
  return d ? { title: d.name, description: d.description?.slice(0, 160) ?? undefined, openGraph: d.image ? { images: [d.image] } : undefined } : { title: 'Not found' };
}
export default async function ProductPage(p: Props) {
  const d = await load(p);
  if (!d) notFound();
  return <ProductView p={d} />;
}
