import { formatUaPhone, type AdminBookingListItem } from '@autohex/contracts';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { formatVisitShort } from '@/lib/admin-bookings';
import { branchDistrict } from '@/lib/branches';
import { cn } from '@/lib/cn';
import { formatUAH } from '@/lib/format';
import { StatusBadge } from './status-badge';

const href = (b: AdminBookingListItem) => `/admin/bookings/${encodeURIComponent(b.id)}`;

/** Скільки рядків у скелетоні (docs/spec.md, M5 «Стани»: 10 рядків). */
const SKELETON_ROWS = 10;

/**
 * Мобільний список (до 1024 px): рядок — посилання з явною стрілкою, а не картка-кнопка (docs/spec.md, M5 «UI»).
 * Першим рядком — статус і номер, далі час візиту і філія, клієнт, авто й послуги.
 */
function BookingRows({ items }: { items: readonly AdminBookingListItem[] }) {
  return (
    <ul className="border-t border-ink lg:hidden" data-testid="bookings-rows">
      {items.map((b) => (
        <li key={b.id} data-booking-row>
          <Link
            href={href(b)}
            className="group flex min-h-16 items-start gap-4 border-b border-line py-4 transition-colors hover:border-line-strong"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <StatusBadge status={b.status} />
                <span className="font-semibold underline-offset-4 group-hover:underline">
                  {b.number}
                </span>
              </span>
              <span className="font-semibold">
                {formatVisitShort(b.startsAt)}, {branchDistrict(b.branch.name)}
              </span>
              <span className="break-words">
                {b.customerName},{' '}
                <span className="whitespace-nowrap">{formatUaPhone(b.customerPhone)}</span>
              </span>
              <span className="text-sm break-words text-ink-muted">
                {[b.car, b.servicesSummary].filter(Boolean).join('. ')}
              </span>
            </span>
            <Icon icon={ArrowRight} className="mt-1 text-ink-muted group-hover:text-ink" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const th = 'px-2 py-2 text-left text-sm font-semibold text-ink-muted first:pl-4 last:pr-4';
const td = 'px-2 py-4 align-top first:pl-4 last:pr-4';

/**
 * Десктопна таблиця (від 1024 px). Увесь рядок клікабельний: номер заявки — посилання, його область
 * розтягнута на рядок (`after:inset-0`), тож у рядку одне посилання для клавіатури й скрінрідера.
 */
function BookingTable({ items }: { items: readonly AdminBookingListItem[] }) {
  return (
    <table
      className="hidden w-full border-collapse border-t border-ink lg:table"
      data-testid="bookings-table"
    >
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className={th}>
            Статус
          </th>
          <th scope="col" className={th}>
            Заявка
          </th>
          <th scope="col" className={th}>
            Візит
          </th>
          <th scope="col" className={th}>
            Філія
          </th>
          <th scope="col" className={th}>
            Клієнт
          </th>
          <th scope="col" className={th}>
            Авто і послуги
          </th>
          <th scope="col" className={cn(th, 'text-right')}>
            Орієнтовно
          </th>
          <th scope="col" className={th}>
            <span className="sr-only">Відкрити</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((b) => (
          <tr
            key={b.id}
            data-booking-row
            className="group relative border-b border-line bg-surface transition-colors hover:bg-paper focus-within:bg-paper"
          >
            <td className={td}>
              <StatusBadge status={b.status} />
            </td>
            <td className={cn(td, 'font-semibold whitespace-nowrap')}>
              <Link
                href={href(b)}
                className="-my-3 inline-block min-w-12 py-3 underline-offset-4 group-hover:underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-ink focus-visible:after:outline-offset-[-3px]"
              >
                {b.number}
              </Link>
            </td>
            <td className={cn(td, 'font-semibold whitespace-nowrap')}>
              {formatVisitShort(b.startsAt)}
            </td>
            <td className={td}>{branchDistrict(b.branch.name)}</td>
            <td className={td}>
              <span className="block">{b.customerName}</span>
              <span className="block whitespace-nowrap text-ink-muted">
                {formatUaPhone(b.customerPhone)}
              </span>
            </td>
            <td className={cn(td, 'max-w-80')}>
              <span className="block">{b.car}</span>
              <span className="block text-ink-muted">{b.servicesSummary}</span>
            </td>
            <td className={cn(td, 'text-right whitespace-nowrap tabular')}>
              {formatUAH(b.estimatedUah)}
            </td>
            <td className={cn(td, 'w-12')}>
              <Icon icon={ArrowRight} className="mt-0.5 text-ink-muted group-hover:text-ink" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Заявки: таблиця на десктопі, список рядків-посилань на телефоні. */
export function BookingsList({ items }: { items: readonly AdminBookingListItem[] }) {
  return (
    <>
      <BookingRows items={items} />
      <BookingTable items={items} />
    </>
  );
}

/** Скелетон списку: 10 рядків тієї самої висоти, що й справжні (мобільний список і таблиця). */
export function BookingsListSkeleton() {
  const rows = Array.from({ length: SKELETON_ROWS }, (_, i) => i);
  return (
    <div aria-hidden data-testid="bookings-skeleton">
      <ul className="border-t border-ink lg:hidden">
        {rows.map((i) => (
          <li key={i} className="flex items-start gap-4 border-b border-line py-4">
            <div className="flex flex-1 flex-col gap-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-24 rounded-full" />
                <Skeleton className="h-5 w-16" />
              </div>
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-4 w-40" />
            </div>
            <span className="size-5 shrink-0" />
          </li>
        ))}
      </ul>
      <div className="hidden border-t border-ink lg:block">
        <div className="h-10 border-b border-line" />
        {rows.map((i) => (
          <div
            key={i}
            className="grid grid-cols-[8rem_6rem_9rem_7rem_1fr_1fr_6rem_3rem] items-start gap-4 border-b border-line bg-surface px-4 py-4"
          >
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-5 w-20" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-5 w-48" />
            </div>
            <Skeleton className="ml-auto h-5 w-16" />
            <span />
          </div>
        ))}
      </div>
    </div>
  );
}
