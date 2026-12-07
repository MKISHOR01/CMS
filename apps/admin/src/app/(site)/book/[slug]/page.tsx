import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BookableServiceDto } from '@cms/shared';
import BookingPicker from '@/components/BookingPicker';
import { getBookings } from '@/lib/site';
type Svc = BookableServiceDto & { timezone: string; maxDaysAhead: number; today: string };
type Props = { params: { slug: string } };
const load = (p: Props) => getBookings<Svc>(`/services/${encodeURIComponent(p.params.slug)}`);
export async function generateMetadata(p: Props): Promise<Metadata> {
  const s = await load(p);
  return s ? { title: `Book ${s.name}`, description: s.description ?? undefined } : { title: 'Not found' };
}
export default async function BookService(p: Props) {
  const s = await load(p);
  if (!s) notFound();
  return <BookingPicker service={s} />;
}
