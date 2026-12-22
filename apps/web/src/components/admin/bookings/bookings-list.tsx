import { formatUaPhone, type AdminBookingListItem } from '@autohex/contracts';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { formatVisitShort, splitServicesSummary } from '@/lib/admin-bookings';
import { branchDistrict } from '@/lib/branches';
import { cn } from '@/lib/cn';
import { formatUAH, keepShortWords } from '@/lib/format';
import { StatusBadge } from './status-badge';

/** Скільки рядків у скелетоні (docs/spec.md, M5 «Стани»: 10 рядків). */
const SKELETON_ROWS = 10;
const skeletonRows = Array.from({ length: SKELETON_ROWS }, (_, i) => i);

/** Орієнтовна сума: «від 1 150 ₴», якщо є ціна «від»; 0 (лише безкоштовний огляд) — «—». */
function estimate(b: AdminBookingListItem): string {
  if (b.estimatedUah === 0) return '—';
  return formatUAH(b.estimatedUah, { from: b.estimateFrom });
}

type ListProps = {
  items: readonly AdminBookingListItem[];
  /** Посилання на картку (пам’ятає фільтри списку для «Усі заявки»). */
  hrefFor: (b: AdminBookingListItem) => string;
};

/**
 * Мобільний список (до 1024 px): рядок — посилання з явною стрілкою, а не картка-кнопка (docs/spec.md, M5 «UI»).
 * Першим рядком — статус і номер, далі час візиту і філія, клієнт, авто й послуги.
 */
function BookingRows({ items, hrefFor }: ListProps) {
  return (
    <ul className="border-t border-ink lg:hidden" data-testid="bookings-rows">
      {items.map((b) => (
        <li key={b.id} data-booking-row>
          <Link
            href={hrefFor(b)}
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
                {keepShortWords([b.car, b.servicesSummary].filter(Boolean).join('. '))}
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
/** Рядок ≈ 64 px: два рядки тексту (48) + 8 зверху й знизу (design M5, коло 1). */
const td = 'px-2 py-2 align-top first:pl-4 last:pr-4';

/**
 * Каркас таблиці: фіксовані ширини колонок (`table-fixed`) спільні для даних і скелетона —
 * колонки не «стрибають», коли дані приходять.
 */
function TableFrame({ children, testId }: { children: ReactNode; testId: string }) {
  return (
    <table
      className="hidden w-full table-fixed border-collapse border-t border-ink lg:table"
      data-testid={testId}
    >
      <colgroup>
        <col className="w-36" />
        <col className="w-24" />
        <col className="w-36" />
        <col className="w-28" />
        <col className="w-56" />
        <col />
        <col className="w-28" />
        <col className="w-12" />
      </colgroup>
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
      <tbody>{children}</tbody>
    </table>
  );
}

/** Послуги в клітинці таблиці: обрізається лише назва першої, «+N» видно завжди; повний перелік — у `title`. */
function ServicesSummary({ summary }: { summary: string }) {
  const { first, more } = splitServicesSummary(summary);
  return (
    <span className="flex min-w-0 gap-1 text-ink-muted" title={summary}>
      <span className="truncate">{first}</span>
      {more && <span className="shrink-0">{more}</span>}
    </span>
  );
}

/**
 * Десктопна таблиця (від 1024 px). Увесь рядок клікабельний: номер заявки — посилання, його область
 * розтягнута на рядок (`after:inset-0`), тож у рядку одне посилання для клавіатури й скрінрідера.
 */
function BookingTable({ items, hrefFor }: ListProps) {
  return (
    <TableFrame testId="bookings-table">
      {items.map((b) => (
        <tr
          key={b.id}
          data-booking-row
          className="group relative border-b border-line bg-surface transition-colors focus-within:bg-paper hover:bg-paper"
        >
          <td className={td}>
            <StatusBadge status={b.status} />
          </td>
          <td className={cn(td, 'font-semibold whitespace-nowrap')}>
            <Link
              href={hrefFor(b)}
              className="-my-3 inline-block min-w-12 py-3 underline-offset-4 group-hover:underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-ink"
            >
              {b.number}
            </Link>
          </td>
          <td className={cn(td, 'font-semibold whitespace-nowrap')}>
            {formatVisitShort(b.startsAt)}
          </td>
          <td className={td}>{branchDistrict(b.branch.name)}</td>
          <td className={td}>
            <span className="block truncate">{b.customerName}</span>
            <span className="block whitespace-nowrap text-ink-muted">
              {formatUaPhone(b.customerPhone)}
            </span>
          </td>
          <td className={td}>
            <span className="block truncate">{b.car}</span>
            <ServicesSummary summary={b.servicesSummary} />
          </td>
          <td className={cn(td, 'text-right whitespace-nowrap tabular')}>{estimate(b)}</td>
          <td className={td}>
            <Icon icon={ArrowRight} className="mt-0.5 text-ink-muted group-hover:text-ink" />
          </td>
        </tr>
      ))}
    </TableFrame>
  );
}

/** Заявки: таблиця на десктопі, список рядків-посилань на телефоні (D-512). */
export function BookingsList(props: ListProps) {
  return (
    <>
      <BookingRows {...props} />
      <BookingTable {...props} />
    </>
  );
}

/** Скелетон списку: 10 рядків тієї самої висоти й тих самих колонок, що й справжні. */
export function BookingsListSkeleton() {
  return (
    <div aria-hidden data-testid="bookings-skeleton">
      <ul className="border-t border-ink lg:hidden">
        {skeletonRows.map((i) => (
          <li key={i} className="flex items-start gap-4 border-b border-line py-4">
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <Skeleton className="h-7 w-24 rounded-full" />
                <Skeleton className="h-6 w-16" />
              </div>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-6 w-56" />
              <Skeleton className="h-5 w-40" />
            </div>
            <span className="size-5 shrink-0" />
          </li>
        ))}
      </ul>
      <TableFrame testId="bookings-table-skeleton">
        {skeletonRows.map((i) => (
          <tr key={i} className="border-b border-line bg-surface">
            <td className={td}>
              <Skeleton className="h-7 w-24 rounded-full" />
            </td>
            <td className={td}>
              <Skeleton className="my-1 h-4 w-14" />
            </td>
            <td className={td}>
              <Skeleton className="my-1 h-4 w-28" />
            </td>
            <td className={td}>
              <Skeleton className="my-1 h-4 w-20" />
            </td>
            <td className={td}>
              <Skeleton className="my-1 h-4 w-24" />
              <Skeleton className="my-1 h-4 w-36 opacity-60" />
            </td>
            <td className={td}>
              <Skeleton className="my-1 h-4 w-40" />
              <Skeleton className="my-1 h-4 w-56 opacity-60" />
            </td>
            <td className={td}>
              <Skeleton className="my-1 ml-auto h-4 w-16" />
            </td>
            <td className={td} />
          </tr>
        ))}
      </TableFrame>
    </div>
  );
}
