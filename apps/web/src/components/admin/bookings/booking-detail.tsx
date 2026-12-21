'use client';

import {
  adminBookingMessages,
  bookingStatusLabels,
  formatKyivDateTime,
  formatUaPhone,
  type BookingStatus,
  type AdminBooking,
} from '@autohex/contracts';
import { ChevronLeft, Phone } from 'lucide-react';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDateTime, listHref } from '@/lib/admin-bookings';
import { ApiRequestError, loadErrorMessage } from '@/lib/api';
import { formatDuration, formatServicePrice, formatUAH, keepShortWords } from '@/lib/format';
import { AdminNote } from './admin-note';
import { useAdminBooking } from './queries';
import { StatusActions } from './status-actions';

function BackLink({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex min-h-12 items-center gap-1 self-start font-semibold underline-offset-4 hover:underline"
    >
      <Icon icon={ChevronLeft} />
      Усі заявки
    </Link>
  );
}

/** Рядок відомостей заявки: підпис ліворуч (над значенням на телефоні), значення праворуч. */
function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 border-b border-line py-4 sm:grid-cols-[10rem_1fr] sm:gap-6">
      <dt className="font-semibold">{title}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

function Details({ booking: b }: { booking: AdminBooking }) {
  const car = [`${b.car.make} ${b.car.model}`, b.car.year].filter(Boolean).join(', ');
  const total = formatUAH(b.estimatedUah, {
    from: b.services.some((s) => s.priceType === 'FROM'),
  });
  return (
    <dl className="border-t border-ink">
      <Row title="Клієнт">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <p className="font-semibold break-words">{b.customer.name}</p>
            <p className="whitespace-nowrap">{formatUaPhone(b.customer.phone)}</p>
            {b.customer.email && <p className="break-all text-ink-muted">{b.customer.email}</p>}
          </div>
          <Button asChild variant="dark" className="w-full sm:w-auto">
            <a href={`tel:${b.customer.phone}`}>
              <Icon icon={Phone} />
              Зателефонувати
            </a>
          </Button>
        </div>
      </Row>
      <Row title="Візит">
        <p className="font-semibold">{formatKyivDateTime(new Date(b.startsAt))}</p>
        <p className="text-ink-muted">Час приїзду авто</p>
      </Row>
      <Row title="Філія">
        <p className="font-semibold">{b.branch.name}</p>
        <p className="text-ink-muted">
          {b.branch.address}, {b.branch.city}
        </p>
      </Row>
      <Row title="Авто">
        <p className="font-semibold">{car}</p>
        {b.car.plate && <p className="text-ink-muted">Держномер {b.car.plate}</p>}
      </Row>
      <Row title="Послуги">
        <ul className="flex flex-col gap-2">
          {b.services.map((s) => (
            <li key={s.name} className="flex items-start justify-between gap-4">
              <span>{keepShortWords(s.name)}</span>
              <span className="shrink-0 font-semibold tabular">{formatServicePrice(s)}</span>
            </li>
          ))}
          <li className="flex items-start justify-between gap-4 border-t border-line pt-2 font-bold">
            <span>Разом, близько {formatDuration(b.estimatedMin)}</span>
            <span className="shrink-0 tabular">{total}</span>
          </li>
        </ul>
      </Row>
      <Row title="Коментар клієнта">
        {b.comment ? (
          <p className="break-words whitespace-pre-line">{b.comment}</p>
        ) : (
          <p className="text-ink-muted">Без коментаря</p>
        )}
      </Row>
    </dl>
  );
}

/** Історія статусів: від першого запису «Створено клієнтом» до останньої зміни, з ім’ям і часом. */
function History({ booking }: { booking: AdminBooking }) {
  return (
    <section
      aria-labelledby="history-title"
      className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4 sm:p-6"
    >
      <h2 id="history-title" className="text-lg font-semibold lg:text-xl">
        Історія
      </h2>
      <ol className="flex flex-col" data-testid="booking-history">
        {booking.history.map((h) => (
          <li key={h.id} className="flex flex-col gap-1 border-b border-line py-2 last:border-b-0">
            <div className="flex items-start justify-between gap-4">
              <p className="font-semibold">
                {h.fromStatus === null
                  ? adminBookingMessages.createdByClient
                  : bookingStatusLabels[h.toStatus]}
              </p>
              <p className="shrink-0 text-sm text-ink-muted">
                <time dateTime={h.createdAt}>{formatDateTime(h.createdAt)}</time>
              </p>
            </div>
            {h.fromStatus !== null && (
              <p className="text-sm text-ink-muted">{h.author ?? 'Адміністратор'}</p>
            )}
            {h.note && <p className="text-sm break-words">Причина: {h.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div
      aria-hidden
      data-testid="booking-skeleton"
      className="flex flex-col gap-6 lg:grid lg:grid-cols-12"
    >
      <div className="flex flex-col gap-4 lg:col-span-12">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-9 w-56 lg:h-12 lg:w-80" />
      </div>
      <Skeleton className="h-36 rounded-md lg:col-span-4 lg:col-start-9 lg:row-start-2" />
      <div className="flex flex-col border-t border-line lg:col-span-8 lg:row-span-3 lg:row-start-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div
            key={i}
            className="grid gap-2 border-b border-line py-4 sm:grid-cols-[10rem_1fr] sm:gap-6"
          >
            <Skeleton className="h-5 w-24" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-5 w-56" />
              <Skeleton className="h-5 w-40" />
            </div>
          </div>
        ))}
      </div>
      <Skeleton className="h-48 rounded-md lg:col-span-4 lg:col-start-9" />
    </div>
  );
}

/**
 * `/admin/bookings/[id]` (docs/spec.md, M5 «UI»): клієнт з «Зателефонувати», візит, філія, авто, послуги
 * з цінами, коментар; праворуч (на телефоні — одразу під заголовком) статус і кнопки, нотатка, історія.
 */
export function BookingDetail({ id, list }: { id: string; list?: string | null }) {
  const query = useAdminBooking(id);
  const back = listHref(list);
  /** Свіжа заявка після 409: щоб пояснити, на що саме інший адміністратор змінив статус. */
  const reload = async (): Promise<BookingStatus | undefined> =>
    (await query.refetch()).data?.status;
  const b = query.data;

  useEffect(() => {
    if (b) document.title = `Заявка ${b.number} · AutoHex Адмінка`;
  }, [b]);

  if (query.isPending) return <DetailSkeleton />;
  if (query.isError && !b) {
    const missing = query.error instanceof ApiRequestError && query.error.status === 404;
    return (
      <div className="flex max-w-2xl flex-col gap-4">
        <BackLink href={back} />
        {missing ? (
          <EmptyState
            message={adminBookingMessages.notFound}
            action={
              <Button asChild variant="secondary">
                <Link href={back}>До списку заявок</Link>
              </Button>
            }
          />
        ) : (
          <InlineError
            message={loadErrorMessage(query.error, adminBookingMessages.bookingLoadFailed)}
            retrying={query.isFetching}
            onRetry={() => void query.refetch()}
          />
        )}
      </div>
    );
  }
  if (!b) return null;

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:grid-rows-[auto_auto_auto_1fr]">
      <div className="flex flex-col gap-2 lg:col-span-12">
        <BackLink href={back} />
        <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">
          Заявка {b.number}
        </h1>
        <p className="text-ink-muted">Створена {formatDateTime(b.createdAt)}</p>
      </div>
      <div className="lg:col-span-4 lg:col-start-9 lg:row-start-2 lg:self-start">
        <StatusActions booking={b} onStale={reload} />
      </div>
      <div className="lg:col-span-8 lg:col-start-1 lg:row-span-3 lg:row-start-2">
        <Details booking={b} />
      </div>
      <div className="lg:col-span-4 lg:col-start-9 lg:row-start-3 lg:self-start">
        <AdminNote bookingId={b.id} initial={b.adminNote} />
      </div>
      <div className="lg:col-span-4 lg:col-start-9 lg:row-start-4 lg:self-start">
        <History booking={b} />
      </div>
    </div>
  );
}
