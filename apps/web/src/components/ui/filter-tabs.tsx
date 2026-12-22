import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Skeleton } from './skeleton';

export type FilterTab = {
  key: string;
  label: string;
  /** Лічильник поруч із підписом: «Нові 3». `null` — ще вантажиться (сіра плашка того ж розміру), undefined — без лічильника. */
  count?: number | null;
  href: string;
  active: boolean;
};

/**
 * Таби-фільтри посиланнями (адреса зберігає фільтр, D-502): активний — жовта смуга знизу, як таб розділу
 * в шапці адмінки. На вузькому екрані рядок прокручується вбік усередині себе, сторінка — ні.
 */
export function FilterTabs({ tabs, label }: { tabs: readonly FilterTab[]; label: string }) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex min-w-max gap-2 border-b border-line">
        {tabs.map((t) => (
          <li key={t.key}>
            <Link
              href={t.href}
              aria-current={t.active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center gap-2 border-y-4 border-t-transparent px-2 font-semibold whitespace-nowrap',
                t.active
                  ? 'border-b-accent text-ink'
                  : 'border-b-transparent text-ink-muted hover:border-b-line-strong hover:text-ink',
              )}
            >
              {t.label}
              {/* Пробіл — щоб доступне ім’я було «Нові 3», а не «Нові3». */}
              {typeof t.count === 'number' && ' '}
              {t.count === null && <Skeleton className="h-5 w-7" />}
              {typeof t.count === 'number' && (
                <span
                  className={cn(
                    'min-w-7 rounded-sm px-1 text-center text-sm tabular',
                    t.active ? 'bg-ink text-paper' : 'bg-line text-ink',
                  )}
                >
                  {t.count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
