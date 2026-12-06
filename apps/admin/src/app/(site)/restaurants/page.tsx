import type { Metadata } from 'next';
import { RestaurantCard as Card } from '@cms/shared';
import Filters, { FilterState } from '@/components/shop/Filters';
import RestaurantCard from '@/components/shop/RestaurantCard';
import { getConfig, getShop } from '@/lib/site';

export const metadata: Metadata = { title: 'Restaurants' };

export default async function Restaurants({ searchParams }: { searchParams: FilterState }) {
  const [config, cuisines] = await Promise.all([getConfig(), getShop<{ name: string }[]>('/cuisines')]);
  const qs = Object.entries({ q: searchParams.q, cuisine: searchParams.cuisine, veg: searchParams.veg, minRating: searchParams.minRating, sort: searchParams.sort, lat: searchParams.lat, lng: searchParams.lng, pageSize: '48' })
    .filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(String(v).slice(0, 80))}`).join('&');
  const data = await getShop<{ items: Card[]; total: number }>(`/restaurants?${qs}`);
  const theme = config.theme;
  return (
    <div>
      <h1 style={{ fontSize: 28, fontWeight: 800, margin: '8px 0 16px' }}>{searchParams.cuisine ? `${searchParams.cuisine} restaurants` : searchParams.q ? `Results for “${searchParams.q.slice(0, 60)}”` : 'Restaurants near you'}</h1>
      <Filters current={searchParams} cuisines={cuisines ?? []} />
      {!data ? <p style={{ color: theme.mutedText }}>We could not load restaurants right now. Please try again in a moment.</p>
        : data.items.length === 0 ? <p style={{ color: theme.mutedText, padding: '40px 0', textAlign: 'center' }}>No restaurants match. Try removing a filter.</p>
        : (
          <>
            <p style={{ color: theme.mutedText, fontSize: 14 }}>{data.total} restaurant{data.total === 1 ? '' : 's'}</p>
            <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))' }}>
              {data.items.map((r) => <RestaurantCard key={r.id} r={r} theme={theme} />)}
            </div>
          </>
        )}
    </div>
  );
}
