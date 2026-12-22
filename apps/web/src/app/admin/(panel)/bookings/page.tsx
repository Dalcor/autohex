import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingsPage } from '@/components/admin/bookings/bookings-page';
import { BookingsPageSkeleton } from '@/components/admin/bookings/bookings-page-skeleton';

export const metadata: Metadata = { title: 'Заявки' };

/**
 * `/admin/bookings` — список заявок (docs/spec.md, M5). Фільтри читаються з адреси в браузері
 * (`useSearchParams`), тому сторінка — у Suspense зі скелетоном тієї самої структури.
 */
export default function AdminBookingsPage() {
  return (
    <Suspense fallback={<BookingsPageSkeleton />}>
      <BookingsPage />
    </Suspense>
  );
}
