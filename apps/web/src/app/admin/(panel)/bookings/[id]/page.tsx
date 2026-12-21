import type { Metadata } from 'next';
import { BookingDetail } from '@/components/admin/bookings/booking-detail';

export const metadata: Metadata = { title: 'Заявка' };

/** `/admin/bookings/[id]` — картка заявки (docs/spec.md, M5). Сюди веде й посилання з листа адміністратору (M6). */
export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingDetail id={id} />;
}
