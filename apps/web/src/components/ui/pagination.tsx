import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

/** Номери сторінок для показу: перша, остання і сусіди поточної; `null` — пропуск «…». */
export function pageItems(page: number, totalPages: number): (number | null)[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const keep = new Set([1, totalPages, page - 1, page, page + 1]);
  const items: (number | null)[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (keep.has(p)) items.push(p);
    else if (items[items.length - 1] !== null) items.push(null);
  }
  return items;
}

const cell =
  'flex min-h-12 min-w-12 items-center justify-center rounded-md px-2 font-semibold tabular';

/**
 * Пагінація «1 2 3» посиланнями: кожна сторінка — своя адреса (фільтри зберігаються в `hrefFor`).
 * Поточна — графітова заливка; «Попередня»/«Наступна» — іконки 48×48 з підписом для скрінрідера.
 */
export function Pagination({
  page,
  totalPages,
  hrefFor,
  className,
}: {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
  className?: string;
}) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Сторінки" className={cn('flex flex-wrap items-center gap-2', className)}>
      {page > 1 && (
        <Link
          href={hrefFor(page - 1)}
          aria-label="Попередня сторінка"
          className={cn(cell, 'hover:bg-surface')}
        >
          <Icon icon={ChevronLeft} />
        </Link>
      )}
      {pageItems(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} aria-hidden className="px-2 text-ink-muted">
            …
          </span>
        ) : (
          <Link
            key={p}
            href={hrefFor(p)}
            aria-label={`Сторінка ${p}`}
            aria-current={p === page ? 'page' : undefined}
            className={cn(
              cell,
              p === page ? 'bg-ink text-paper' : 'border border-line bg-surface hover:border-ink',
            )}
          >
            {p}
          </Link>
        ),
      )}
      {page < totalPages && (
        <Link
          href={hrefFor(page + 1)}
          aria-label="Наступна сторінка"
          className={cn(cell, 'hover:bg-surface')}
        >
          <Icon icon={ChevronRight} />
        </Link>
      )}
    </nav>
  );
}
