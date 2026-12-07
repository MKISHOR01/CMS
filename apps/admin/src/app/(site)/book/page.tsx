import type { Metadata } from 'next';
import { BookableServiceDto } from '@cms/shared';
import ServiceCard from '@/components/ServiceCard';
import { getBookings, getConfig } from '@/lib/site';
export const metadata: Metadata = { title: 'Book a service' };
export default async function BookList() {
  const [list, config] = await Promise.all([getBookings<BookableServiceDto[]>('/services'), getConfig()]);
  const theme = config.theme;
  return (
    <div>
      <h1 style={{ fontSize: 28, fontWeight: 800, margin: '8px 0 16px' }}>Book a service</h1>
      {!list ? <p style={{ color: theme.mutedText }}>Booking is not available right now.</p>
        : list.length === 0 ? <p style={{ color: theme.mutedText }}>Nothing to book yet. Please check back soon.</p>
        : <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))' }}>{list.map((s) => <ServiceCard key={s.id} s={s} theme={theme} />)}</div>}
    </div>
  );
}
