'use client';

import type { Branch } from '@autohex/contracts';
import { MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Disclosure } from '@/components/ui/disclosure';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import {
  formatPhone,
  formatWeekHours,
  kyivWeekday,
  phoneHref,
  statusLabel,
  weekSchedule,
} from '@/lib/branches';
import { cn } from '@/lib/cn';
import { routeUrl } from '@/lib/site';

/** Статус на зараз: крапка (зелена — відкрито) і текст з API «Відкрито до 19:00». */
export function BranchStatus({ branch, className }: { branch: Branch; className?: string }) {
  return (
    <p className={cn('flex items-center gap-2 text-sm font-medium', className)}>
      <span
        aria-hidden
        className={cn(
          'size-2 shrink-0 rounded-full',
          branch.isOpenNow ? 'bg-success' : 'bg-ink-muted',
        )}
      />
      {statusLabel(branch.todayLabel)}
    </p>
  );
}

/** Графік на тиждень по днях; сьогоднішній день (у Києві) виділено. */
function WeekSchedule({ branch }: { branch: Branch }) {
  // Вміст Collapsible рендериться лише після розкриття, тобто вже в браузері: розбіжності «зараз»
  // між сервером і клієнтом (гідратація) тут не буває.
  const today = kyivWeekday(new Date());
  return (
    <dl className="grid max-w-xs grid-cols-[1fr_auto] gap-x-6 text-sm">
      {weekSchedule(branch.hours).map((d) => {
        const isToday = d.weekday === today;
        return (
          <div key={d.weekday} className="contents">
            <dt className={cn('py-1', isToday && 'font-semibold')}>
              {d.day}
              {isToday && <span className="sr-only">, сьогодні</span>}
            </dt>
            <dd className={cn('py-1 text-right', isToday ? 'font-semibold' : 'text-ink-muted')}>
              {d.hours}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

type BranchRowProps = {
  branch: Branch;
  /** Заголовок рядка: повна назва на /branches, район на головній. */
  title: string;
  heading?: 'h2' | 'h3';
  /** Кнопка запису: «Записатися сюди» або на найближчий час. */
  book: { href: string; label: string };
  /** `summary` — графік одним рядком під адресою; `week` — розкривний графік по днях (/branches). */
  schedule?: 'summary' | 'week';
};

/**
 * Рядок філії: назва і статус, адреса з графіком, телефон, «Записатися» і «Маршрут».
 * Спільний для секції «Філії» на головній і сторінки /branches. Таблиця-список, не картка.
 */
export function BranchRow({
  branch,
  title,
  heading: Heading = 'h3',
  book,
  schedule = 'summary',
}: BranchRowProps) {
  return (
    <li
      data-testid={`branch-${branch.slug}`}
      className={cn(
        'grid gap-2 border-b border-line py-6 lg:grid-cols-12 lg:gap-6',
        schedule === 'week' ? 'lg:items-start' : 'lg:items-center',
      )}
    >
      <div className="lg:col-span-3">
        <Heading className="text-xl font-bold">{title}</Heading>
        <BranchStatus branch={branch} className="mt-2" />
      </div>
      <div className="flex flex-col lg:col-span-3">
        <p className="flex items-start gap-2">
          <Icon icon={MapPin} className="mt-0.5 text-ink-muted" />
          <span>
            {branch.address}
            {schedule === 'summary' && (
              <span className="block text-sm text-ink-muted">{formatWeekHours(branch.hours)}</span>
            )}
          </span>
        </p>
        {schedule === 'week' && (
          <Disclosure label="Графік на тиждень" className="mt-2">
            <WeekSchedule branch={branch} />
          </Disclosure>
        )}
      </div>
      <a
        href={phoneHref(branch.phone)}
        className="flex min-h-12 items-center gap-2 self-start font-semibold whitespace-nowrap lg:col-span-2 lg:self-auto"
      >
        <Icon icon={Phone} className="text-ink-muted" />
        {formatPhone(branch.phone)}
      </a>
      {/* Кнопка з часом («Записатися на завтра, 08:00») може не вміститися поряд з «Маршрут»
          на 360 px — тоді «Маршрут» переноситься на другий рядок, без горизонтальної прокрутки. */}
      <div className="flex flex-wrap gap-2 lg:col-span-4 lg:justify-end">
        <Button asChild variant="dark" className="grow lg:grow-0">
          <Link href={book.href}>{book.label}</Link>
        </Button>
        <Button asChild variant="secondary" className="grow lg:grow-0">
          <a href={routeUrl(branch.lat, branch.lng)} target="_blank" rel="noopener noreferrer">
            Маршрут
          </a>
        </Button>
      </div>
    </li>
  );
}

/** Скелетон списку філій: ті самі рядки й висоти, що й BranchRow. */
export function BranchRowsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <ul aria-hidden className="border-t border-ink">
      {Array.from({ length: count }, (_, i) => (
        <li
          key={i}
          className="grid gap-2 border-b border-line py-6 lg:grid-cols-12 lg:items-center lg:gap-6"
        >
          <div className="flex flex-col gap-2 lg:col-span-3">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-5 w-36" />
          </div>
          <div className="flex flex-col gap-2 lg:col-span-3">
            <Skeleton className="h-6 w-64 max-w-full" />
            <Skeleton className="h-5 w-52 max-w-full" />
          </div>
          <div className="flex min-h-12 items-center lg:col-span-2">
            <Skeleton className="h-6 w-36" />
          </div>
          <div className="flex gap-2 lg:col-span-4 lg:justify-end">
            <Skeleton className="h-12 flex-1 rounded-md lg:w-52 lg:flex-none" />
            <Skeleton className="h-12 flex-1 rounded-md lg:w-28 lg:flex-none" />
          </div>
        </li>
      ))}
    </ul>
  );
}
