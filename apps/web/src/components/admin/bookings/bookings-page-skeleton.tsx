import { FilterTabs } from '@/components/ui/filter-tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { RESET_FILTERS } from '@/lib/admin-bookings';
import { BookingsListSkeleton } from './bookings-list';
import { statusTabs } from './status-tabs';

/**
 * Скелетон усієї сторінки заявок за її реальною структурою (design M5 5): заголовок (на десктопі його
 * видно лише скрінрідеру, D-505), справжні таби з плашками замість лічильників, рядок пошуку з кнопкою
 * фільтрів (телефон) чи пошук, філія й дати (десктоп), далі таблиця з тими самими колонками.
 */
export function BookingsPageSkeleton() {
  return (
    <div aria-hidden inert className="flex flex-col gap-6">
      <Skeleton className="h-9 w-40 lg:hidden" />
      <FilterTabs label="Статус заявок" tabs={statusTabs(RESET_FILTERS, undefined)} />
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-end lg:gap-6">
        <div className="flex items-end gap-2 lg:col-span-4">
          <Skeleton className="h-20 flex-1" />
          <Skeleton className="size-12 shrink-0 lg:hidden" />
        </div>
        <Skeleton className="hidden h-20 lg:col-span-4 lg:block" />
        <Skeleton className="hidden h-20 lg:col-span-2 lg:block" />
        <Skeleton className="hidden h-20 lg:col-span-2 lg:block" />
      </div>
      <BookingsListSkeleton />
    </div>
  );
}
