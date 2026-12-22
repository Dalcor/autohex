import { bookingStatuses, bookingStatusTabLabels, type AdminBookingList } from '@autohex/contracts';
import type { FilterTab } from '@/components/ui/filter-tabs';
import { bookingsHref, type BookingFilters } from '@/lib/admin-bookings';

/**
 * Таби статусів з лічильниками. Поки лічильників ще немає (`data` не прийшла) — `count: null`,
 * таб показує сіру плашку на місці числа: скелетон тієї ж ширини, що й готовий таб (design M5 5).
 */
export function statusTabs(f: BookingFilters, data: AdminBookingList | undefined): FilterTab[] {
  const counts = data?.counts;
  const total = counts ? bookingStatuses.reduce((sum, s) => sum + counts[s], 0) : undefined;
  return [
    ...bookingStatuses.map((s) => ({
      key: s,
      label: bookingStatusTabLabels[s],
      count: counts ? counts[s] : null,
      href: bookingsHref(f, { status: s }),
      active: f.status === s,
    })),
    {
      key: 'all',
      label: 'Усі',
      count: total ?? null,
      href: bookingsHref(f, { status: 'all' }),
      active: f.status === 'all',
    },
  ];
}
