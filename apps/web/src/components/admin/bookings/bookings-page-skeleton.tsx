import { Skeleton } from '@/components/ui/skeleton';
import { BookingsListSkeleton } from './bookings-list';

/** Скелетон усієї сторінки заявок: заголовок, таби, пошук і фільтри, 10 рядків. */
export function BookingsPageSkeleton() {
  return (
    <div aria-hidden className="flex flex-col gap-6">
      <Skeleton className="h-9 w-40 lg:h-12 lg:w-56" />
      <div className="flex gap-4 border-b border-line py-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-6 w-24 shrink-0" />
        ))}
      </div>
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-6">
        <Skeleton className="h-20 lg:col-span-4" />
        <Skeleton className="h-12 lg:hidden" />
        <Skeleton className="hidden h-20 lg:col-span-3 lg:block" />
        <Skeleton className="hidden h-20 lg:col-span-2 lg:block" />
        <Skeleton className="hidden h-20 lg:col-span-2 lg:block" />
      </div>
      <BookingsListSkeleton />
    </div>
  );
}
