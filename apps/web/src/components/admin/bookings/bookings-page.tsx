'use client';

import {
  adminBookingMessages,
  bookingStatuses,
  bookingStatusTabLabels,
  type AdminBookingList,
} from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FilterTabs, type FilterTab } from '@/components/ui/filter-tabs';
import { Icon } from '@/components/ui/icon';
import { InlineError } from '@/components/ui/inline-error';
import { Pagination } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { TextField } from '@/components/ui/text-field';
import {
  bookingsHref,
  bookingsTabTitle,
  emptyTabMessages,
  hasNarrowingFilters,
  parseFilters,
  RESET_FILTERS,
  type BookingFilters,
} from '@/lib/admin-bookings';
import { loadErrorMessage } from '@/lib/api';
import { branchDistrict, branchesQuery } from '@/lib/branches';
import { cn } from '@/lib/cn';
import { BookingsList, BookingsListSkeleton } from './bookings-list';
import { useAdminBookings } from './queries';

/** Пауза після останньої літери, перш ніж пошук піде в адресу і в API. */
const SEARCH_DEBOUNCE_MS = 400;
const ALL_BRANCHES = 'all';

function statusTabs(f: BookingFilters, data: AdminBookingList | undefined): FilterTab[] {
  const counts = data?.counts;
  const total = counts ? bookingStatuses.reduce((sum, s) => sum + counts[s], 0) : undefined;
  return [
    ...bookingStatuses.map((s) => ({
      key: s,
      label: bookingStatusTabLabels[s],
      count: counts?.[s],
      href: bookingsHref(f, { status: s }),
      active: f.status === s,
    })),
    {
      key: 'all',
      label: 'Усі',
      count: total,
      href: bookingsHref(f, { status: 'all' }),
      active: f.status === 'all',
    },
  ];
}

/**
 * Пошук: адреса оновлюється через 400 мс після останньої літери. Зміна адреси ззовні (скинути фільтри,
 * «Назад») переписує поле; власна — ні, щоб не з’їсти літери, набрані поки йшла пауза.
 */
function SearchField({ q }: { q: string }) {
  const router = useRouter();
  const search = useSearchParams().toString();
  const [text, setText] = useState(q);
  const [seen, setSeen] = useState(q);
  const [pushed, setPushed] = useState<string | null>(null);
  if (q !== seen) {
    setSeen(q);
    if (q !== pushed) setText(q);
  }

  useEffect(() => {
    const next = text.trim();
    const current = parseFilters(new URLSearchParams(search));
    if (next === current.q) return;
    const timer = setTimeout(() => {
      setPushed(next);
      router.replace(bookingsHref(current, { q: next }), { scroll: false });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, search, router]);

  return (
    <TextField
      label="Пошук"
      type="search"
      inputMode="search"
      enterKeyHint="search"
      placeholder="Номер, телефон або ім’я"
      autoComplete="off"
      value={text}
      onChange={(e) => setText(e.target.value)}
      className="lg:col-span-4"
    />
  );
}

/**
 * `/admin/bookings` (docs/spec.md, M5 «UI»): таби статусів з лічильниками, філія, період, пошук; таблиця
 * на десктопі, рядки-посилання на телефоні; 20 на сторінку; автооновлення кожні 30 с; у вкладці — «(3) …».
 * Усі фільтри — в адресі сторінки (посилання можна переслати, AC-M5-03).
 */
export function BookingsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const filters = parseFilters(params);
  const query = useAdminBookings(filters);
  const branches = useQuery(branchesQuery);
  const panelId = useId();
  const narrowing = hasNarrowingFilters(filters);
  const panelFilters = [filters.branch, filters.from, filters.to].filter(Boolean).length;
  const [panelOpen, setPanelOpen] = useState(panelFilters > 0);

  const newCount = query.data?.counts.NEW;
  useEffect(() => {
    if (newCount === undefined) return;
    document.title = bookingsTabTitle(newCount);
  }, [newCount]);

  const replace = (patch: Partial<BookingFilters>) =>
    router.replace(bookingsHref(filters, patch), { scroll: false });

  const branchOptions = [
    { value: ALL_BRANCHES, label: 'Усі філії' },
    ...(branches.data ?? []).map((b) => ({ value: b.slug, label: branchDistrict(b.name) })),
  ];
  // Філія з посилання, якої ще немає в списку (вантажиться чи вимкнена), — щоб Select не був порожнім.
  if (filters.branch && !branchOptions.some((o) => o.value === filters.branch)) {
    branchOptions.push({ value: filters.branch, label: filters.branch });
  }

  const data = query.data;
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  let content: ReactNode;
  if (query.isPending) content = <BookingsListSkeleton />;
  else if (query.isError && !data)
    content = (
      <InlineError
        message={loadErrorMessage(query.error, adminBookingMessages.listLoadFailed)}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    );
  else if (data && data.items.length > 0) content = <BookingsList items={data.items} />;
  else if (data && data.total > 0)
    content = (
      <EmptyState
        message="На цій сторінці заявок немає."
        action={
          <Button asChild variant="secondary">
            <Link href={bookingsHref(filters)}>На першу сторінку</Link>
          </Button>
        }
      />
    );
  else if (narrowing)
    content = (
      <EmptyState
        message={`${adminBookingMessages.emptyFiltered}.`}
        action={
          <Button asChild variant="secondary">
            <Link href={bookingsHref(RESET_FILTERS)}>Скинути фільтри</Link>
          </Button>
        }
      />
    );
  else if (data && Object.values(data.counts).some((n) => n > 0) && filters.status !== 'all')
    content = (
      <EmptyState
        message={emptyTabMessages[filters.status]}
        action={
          <Button asChild variant="secondary">
            <Link href={bookingsHref(filters, { status: 'all' })}>Показати всі заявки</Link>
          </Button>
        }
      />
    );
  else content = <EmptyState message={adminBookingMessages.emptyAll} />;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] leading-tight font-bold lg:text-[2.5rem]">Заявки</h1>

      <FilterTabs label="Статус заявок" tabs={statusTabs(filters, data)} />

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:items-end lg:gap-6">
        <SearchField q={filters.q} />
        <Button
          variant="secondary"
          className="lg:hidden"
          aria-expanded={panelOpen}
          aria-controls={panelId}
          onClick={() => setPanelOpen((v) => !v)}
        >
          <Icon icon={SlidersHorizontal} />
          {panelFilters > 0 ? `Філія і період: ${panelFilters}` : 'Філія і період'}
        </Button>
        <div
          id={panelId}
          className={cn(
            panelOpen ? 'grid' : 'hidden',
            'grid-cols-2 gap-4 lg:col-span-8 lg:grid lg:grid-cols-8 lg:items-end lg:gap-6',
          )}
        >
          <Select
            label="Філія"
            options={branchOptions}
            value={filters.branch ?? ALL_BRANCHES}
            onValueChange={(v) => replace({ branch: v === ALL_BRANCHES ? null : v })}
            className="col-span-2 lg:col-span-3"
          />
          <TextField
            label="Візит з"
            type="date"
            value={filters.from ?? ''}
            max={filters.to ?? undefined}
            onChange={(e) => replace({ from: e.target.value || null })}
            className="lg:col-span-2"
          />
          <TextField
            label="по"
            type="date"
            value={filters.to ?? ''}
            min={filters.from ?? undefined}
            onChange={(e) => replace({ to: e.target.value || null })}
            className="lg:col-span-2"
          />
          {narrowing && (
            <Button asChild variant="ghost" className="col-span-2 justify-start lg:col-span-1">
              <Link href={bookingsHref(RESET_FILTERS)}>Скинути</Link>
            </Button>
          )}
        </div>
      </div>

      {query.isError && data && (
        <InlineError
          message={loadErrorMessage(query.error, 'Не вдалося оновити список. Спробуйте ще раз.')}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      )}

      <div
        aria-busy={query.isPlaceholderData || undefined}
        className={cn('transition-opacity', query.isPlaceholderData && 'opacity-60')}
      >
        {content}
      </div>

      {data && data.items.length > 0 && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">
            {(data.page - 1) * data.pageSize + 1}–
            {(data.page - 1) * data.pageSize + data.items.length} з {data.total}
          </p>
          <Pagination
            page={filters.page}
            totalPages={totalPages}
            hrefFor={(page) => bookingsHref(filters, { page })}
          />
        </div>
      )}
    </div>
  );
}
