import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RestaurantDetail } from '@cms/shared';
import MenuView from '@/components/shop/MenuView';
import { getShop } from '@/lib/site';

type Props = { params: { slug: string }; searchParams: { lat?: string; lng?: string } };

const fetchRestaurant = (p: Props) => {
  const near = p.searchParams.lat && p.searchParams.lng ? `?lat=${encodeURIComponent(p.searchParams.lat)}&lng=${encodeURIComponent(p.searchParams.lng)}` : '';
  return getShop<RestaurantDetail>(`/restaurants/${encodeURIComponent(p.params.slug)}${near}`);
};

export async function generateMetadata(p: Props): Promise<Metadata> {
  const r = await fetchRestaurant(p);
  return r ? { title: r.name, description: `${r.cuisines.join(', ')}. Order online from ${r.name}.` } : { title: 'Restaurant' };
}

export default async function RestaurantPage(p: Props) {
  const r = await fetchRestaurant(p);
  if (!r) notFound();
  return <MenuView r={r} />;
}
