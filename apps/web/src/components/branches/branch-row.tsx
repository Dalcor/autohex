'use client';

import type { Branch } from '@autohex/contracts';
import { MapPin, Phone } from 'lucide-react';
import Image from 'next/image';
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
import { branchPhoto } from '@/lib/branch-photos';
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
  /**
   * Фото філії (/branches, D-721): `eager` — перший рядок, він у першому екрані; `lazy` — решта.
   * Без пропа (головна) або без фото для slug — рядок без фото.
   */
  photo?: 'eager' | 'lazy';
};

/**
 * Сітка рядка. Телефон: колонка тексту + мініатюра 96×72 праворуч від назви і статусу (D-721).
 * ≥1024: 12 колонок — фото 2, назва 3, адреса 3, телефон і кнопки 4.
 */
const ROW_GRID =
  'grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-b border-line py-6 lg:grid-cols-12 lg:gap-6';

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
  photo: photoLoading,
}: BranchRowProps) {
  const photo = photoLoading ? branchPhoto(branch.slug) : undefined;
  return (
    <li
      data-testid={`branch-${branch.slug}`}
      className={cn(ROW_GRID, schedule === 'week' || photo ? 'lg:items-start' : 'lg:items-center')}
    >
      {photo && (
        <Image
          src={photo.src}
          alt={photo.alt}
          width={photo.width}
          height={photo.height}
          loading={photoLoading}
          sizes="(min-width: 1024px) 180px, 96px"
          data-testid={`branch-photo-${branch.slug}`}
          // Фіксована висота (не лише aspect): бите фото без неї розтягується під alt-текст (e2e-r1 P3).
          // bg-line — видно місце фото, поки воно вантажиться або якщо не завантажилось (P4).
          className="col-start-2 row-start-1 aspect-[4/3] h-18 w-24 self-start overflow-hidden rounded-lg bg-line object-cover lg:col-span-2 lg:col-start-1 lg:h-auto lg:w-full"
        />
      )}
      <div
        className={cn(
          'col-start-1 row-start-1 min-w-0',
          photo ? 'lg:col-span-3 lg:col-start-3' : 'col-span-2 lg:col-span-3',
        )}
      >
        <Heading className="text-xl font-bold">{title}</Heading>
        <BranchStatus branch={branch} className="mt-2" />
      </div>
      <div className="col-span-2 flex flex-col lg:col-span-3">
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
      {/* З фото на ≥1024 телефон стоїть над кнопками в одній колонці: колонки віддано фото. */}
      <div
        className={cn(
          'col-span-2 grid gap-2',
          photo ? 'lg:col-span-4 lg:justify-items-end' : 'lg:col-span-6 lg:grid-cols-6 lg:gap-6',
        )}
      >
        <a
          href={phoneHref(branch.phone)}
          className={cn(
            'flex min-h-12 items-center gap-2 self-start font-semibold whitespace-nowrap',
            // З фото колонки вирівняні за верхом: -12 px ставлять текст телефону на рівень назви, зона лишається 48.
            photo ? 'lg:-mt-3' : 'lg:col-span-2 lg:self-auto',
          )}
        >
          <Icon icon={Phone} className="text-ink-muted" />
          {formatPhone(branch.phone)}
        </a>
        {/* Кнопка з часом («Записатися на завтра, 08:00») може не вміститися поряд з «Маршрут»
            на 360 px — тоді «Маршрут» переноситься на другий рядок, без горизонтальної прокрутки. */}
        <div className={cn('flex flex-wrap gap-2 lg:justify-end', !photo && 'lg:col-span-4')}>
          <Button asChild variant="dark" className="grow lg:grow-0">
            <Link href={book.href}>{book.label}</Link>
          </Button>
          <Button asChild variant="secondary" className="grow lg:grow-0">
            <a href={routeUrl(branch.lat, branch.lng)} target="_blank" rel="noopener noreferrer">
              Маршрут
            </a>
          </Button>
        </div>
      </div>
    </li>
  );
}

/**
 * Скелетон списку філій: ті самі рядки й висоти, що й BranchRow.
 * `photo` — місце під фото тих самих розмірів (/branches); без нього — як на головній.
 */
export function BranchRowsSkeleton({
  count = 3,
  photo = false,
}: {
  count?: number;
  photo?: boolean;
}) {
  return (
    <ul aria-hidden className="border-t border-ink">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={cn(ROW_GRID, photo ? 'lg:items-start' : 'lg:items-center')}>
          {photo && (
            <Skeleton className="col-start-2 row-start-1 aspect-[4/3] h-18 w-24 self-start rounded-lg lg:col-span-2 lg:col-start-1 lg:h-auto lg:w-full" />
          )}
          <div
            className={cn(
              'col-start-1 row-start-1 flex flex-col gap-2',
              photo ? 'lg:col-span-3 lg:col-start-3' : 'col-span-2 lg:col-span-3',
            )}
          >
            <Skeleton className="h-7 w-40 max-w-full" />
            <Skeleton className="h-5 w-36 max-w-full" />
          </div>
          <div className="col-span-2 flex flex-col gap-2 lg:col-span-3">
            <Skeleton className="h-6 w-64 max-w-full" />
            <Skeleton className="h-5 w-52 max-w-full" />
          </div>
          <div
            className={cn(
              'col-span-2 grid gap-2',
              photo
                ? 'lg:col-span-4 lg:justify-items-end'
                : 'lg:col-span-6 lg:grid-cols-6 lg:gap-6',
            )}
          >
            <div className={cn('flex min-h-12 items-center', photo ? 'lg:-mt-3' : 'lg:col-span-2')}>
              <Skeleton className="h-6 w-36" />
            </div>
            <div className={cn('flex w-full gap-2 lg:justify-end', !photo && 'lg:col-span-4')}>
              <Skeleton className="h-12 flex-1 rounded-md lg:w-52 lg:flex-none" />
              <Skeleton className="h-12 flex-1 rounded-md lg:w-28 lg:flex-none" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
