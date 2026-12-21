'use client';

import { formatKyivDateTime, type PublicBooking } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, CircleCheck, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch, ApiRequestError } from '@/lib/api';
import { BOOKING_STORAGE_KEY, useBookingDraft } from '@/lib/booking/store';
import { formatTotal } from '@/lib/booking/totals';
import { formatPhone, phoneHref } from '@/lib/branches';
import { formatDuration, formatServicePrice } from '@/lib/format';
import { routeUrl } from '@/lib/site';

const NOT_FOUND = 'NOT_FOUND';

export function SuccessSkeleton() {
  return (
    <div aria-hidden data-testid="success-skeleton" className="flex flex-col gap-6">
      <Skeleton className="h-9 w-48 lg:h-12" />
      <Skeleton className="h-24 w-full max-w-md rounded-lg" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-6 w-72 max-w-full" />
      </div>
      <div className="flex gap-2">
        <Skeleton className="h-12 w-32 rounded-md" />
        <Skeleton className="h-12 w-48 rounded-md" />
      </div>
    </div>
  );
}

function Details({ booking, token }: { booking: PublicBooking; token: string }) {
  const b = booking.branch;
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <h1 className="flex items-center gap-2 text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">
          <CircleCheck aria-hidden className="size-8 shrink-0 text-success lg:size-10" />
          Ви записані
        </h1>
        <p className="text-lg">
          Номер запису{' '}
          <strong data-testid="booking-number" className="text-2xl lg:text-[2rem]">
            {booking.number}
          </strong>
        </p>
        {/* Що далі — у першому екрані, одразу під номером. */}
        <p className="max-w-[68ch] text-ink-muted">
          Адміністратор зателефонує вам протягом 30 хвилин у робочий час для підтвердження.
        </p>
      </div>

      <dl className="grid max-w-2xl border-t border-ink">
        <div className="grid gap-1 border-b border-line py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
          <dt className="text-ink-muted">Дата і час</dt>
          <dd data-testid="booking-when" className="text-xl font-bold">
            {formatKyivDateTime(new Date(booking.startsAt))}
          </dd>
        </div>
        <div className="grid gap-1 border-b border-line py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
          <dt className="text-ink-muted">Філія</dt>
          <dd>
            <p className="font-semibold">{b.name}</p>
            <p>
              {b.address}, {b.city}
            </p>
            <a
              href={phoneHref(b.phone)}
              className="flex min-h-12 items-center gap-2 self-start font-semibold"
            >
              <Icon icon={Phone} className="text-ink-muted" />
              {formatPhone(b.phone)}
            </a>
          </dd>
        </div>
        <div className="grid gap-1 border-b border-line py-4 sm:grid-cols-[12rem_1fr] sm:gap-6">
          <dt className="text-ink-muted">Послуги</dt>
          <dd>
            <ul className="flex flex-col gap-1">
              {booking.services.map((s) => (
                <li key={s.name} className="flex justify-between gap-4">
                  <span>{s.name}</span>
                  <span className="shrink-0">{formatServicePrice(s)}</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 flex justify-between gap-4 font-semibold">
              <span>Разом, близько {formatDuration(booking.estimatedMin)}</span>
              <span className="shrink-0">{formatTotal(booking.services)}</span>
            </p>
          </dd>
        </div>
      </dl>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button asChild variant="dark">
          <a href={routeUrl(b.lat, b.lng)} target="_blank" rel="noopener noreferrer">
            <Icon icon={MapPin} />
            Маршрут
          </a>
        </Button>
        {/* Без атрибута download: файл віддає API з Content-Disposition: attachment, а помилку (запис
            видалили) браузер покаже сторінкою, а не збереже як .ics. */}
        <Button asChild variant="secondary">
          <a href={`/api/bookings/public/${encodeURIComponent(token)}/calendar.ics`}>
            <Icon icon={CalendarPlus} />
            Додати в календар
          </a>
        </Button>
      </div>

      <Link
        href="/"
        className="flex min-h-12 items-center self-start font-semibold underline underline-offset-4"
      >
        На головну
      </Link>
    </div>
  );
}

const MAIN = 'mx-auto w-full max-w-page flex-1 px-4 py-8 sm:px-6 lg:px-12 lg:py-16 xl:px-0';

/** Скелетон сторінки успіху разом з полями сторінки — для Suspense поки читається адреса. */
export function SuccessPageSkeleton() {
  return (
    <main className={MAIN}>
      <SuccessSkeleton />
    </main>
  );
}

/**
 * Сторінка успіху `/booking/success?token=…` (docs/spec.md, M3). Дані — з API за токеном, тож
 * перезавантаження їх не губить (AC-M3-15); стан майстра очищується одразу.
 */
export function BookingSuccess() {
  const token = useSearchParams().get('token') ?? '';
  const query = useQuery({
    queryKey: ['booking', token],
    queryFn: () => apiFetch<PublicBooking>(`/bookings/public/${encodeURIComponent(token)}`),
    enabled: token !== '',
    retry: (count, e) => !(e instanceof ApiRequestError && e.code === NOT_FOUND) && count < 1,
  });

  useEffect(() => {
    useBookingDraft.getState().reset();
    try {
      sessionStorage.removeItem(BOOKING_STORAGE_KEY);
    } catch {
      // Сховище недоступне (приватний режим) — стан і так не зберігався.
    }
  }, []);

  const notFound =
    token === '' || (query.error instanceof ApiRequestError && query.error.code === NOT_FOUND);

  return (
    <main className={MAIN}>
      {notFound ? (
        <div className="flex max-w-2xl flex-col gap-6">
          <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">
            Запис не знайдено
          </h1>
          <EmptyState
            message="Такого запису немає. Перевірте посилання або запишіться ще раз."
            action={
              <Button asChild>
                <Link href="/booking">Записатися</Link>
              </Button>
            }
          />
        </div>
      ) : (
        <QueryView query={query} skeleton={<SuccessSkeleton />}>
          {(booking) => <Details booking={booking} token={token} />}
        </QueryView>
      )}
    </main>
  );
}
