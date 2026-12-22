import type { Metadata } from 'next';
import { BookingDetail } from '@/components/admin/bookings/booking-detail';

export const metadata: Metadata = { title: 'Заявка' };

/** `/admin/bookings/[id]` — картка заявки (docs/spec.md, M5). Сюди веде й посилання з листа адміністратору (M6). */
export default async function AdminBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  /** `?list=` — фільтри списку, з якого відкрили картку: «Усі заявки» повертає саме туди (D-520). */
  searchParams: Promise<{ list?: string | string[] }>;
}) {
  const { id } = await params;
  const { list } = await searchParams;
  return <BookingDetail id={id} list={typeof list === 'string' ? list : null} />;
}
