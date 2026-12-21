'use client';

import type { Service, ServiceCategory } from '@autohex/contracts';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { AnchorTabs, useAnchorSpy } from '@/components/ui/anchor-tabs';
import { Button } from '@/components/ui/button';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatDuration, formatServicePrice } from '@/lib/format';
import { bookingUrl } from '@/lib/site';
import { PRICE_NOTE } from './price-note';
import { ServicesEmpty } from './services-empty';
import { useServices } from './use-services';

/** id розділу категорії на сторінці: /services#brakes. */
const sectionId = (slug: string) => slug;

/**
 * Сітка рядка прайсу — спільна для рядка і скелетона (docs/spec.md, M1: «назва — ціна — тривалість»).
 * 360: назва | ціна, опис на всю ширину, ≈ тривалість | «Записатися».
 * ≥1024: назва з описом (6 колонок) — ціна — тривалість — кнопка в одну лінію.
 */
const ROW =
  'grid grid-cols-[1fr_auto] items-start gap-x-4 gap-y-2 border-b border-line py-4 lg:grid-cols-12 lg:gap-x-6 lg:gap-y-1';
const CELL = {
  name: 'col-start-1 row-start-1 min-w-0 lg:col-span-6',
  description: 'col-span-2 row-start-2 lg:col-span-6 lg:col-start-1',
  price:
    'col-start-2 row-start-1 justify-self-end text-right lg:col-span-2 lg:col-start-7 lg:row-span-2 lg:self-center',
  duration:
    'col-start-1 self-center lg:col-span-2 lg:col-start-9 lg:row-span-2 lg:row-start-1 lg:justify-self-end lg:text-right',
  action:
    'col-start-2 self-center justify-self-end lg:col-span-2 lg:col-start-11 lg:row-span-2 lg:row-start-1',
} as const;

/** Рядок прайсу. Рядок — не кнопка: клікабельна лише «Записатися» (docs/spec.md, M1, UI). */
function ServiceRow({ service }: { service: Service }) {
  // Без опису тривалість і кнопка піднімаються в другий ряд, щоб не лишалось порожнього.
  const lastRow = service.description ? 'row-start-3' : 'row-start-2';
  return (
    <li className={ROW}>
      <h3 className={cn(CELL.name, 'text-lg leading-snug font-semibold')}>{service.name}</h3>
      <p className={cn(CELL.price, 'text-lg font-semibold whitespace-nowrap tabular')}>
        {formatServicePrice(service)}
      </p>
      {service.description && (
        <p className={cn(CELL.description, 'max-w-[68ch] text-sm text-ink-muted')}>
          {service.description}
        </p>
      )}
      <p className={cn(CELL.duration, lastRow, 'text-ink-muted')}>
        ≈ {formatDuration(service.durationMin)}
      </p>
      <div className={cn(CELL.action, lastRow)}>
        <Button asChild variant="secondary">
          <Link
            href={bookingUrl({ services: [service.slug] })}
            aria-label={`Записатися: ${service.name}`}
          >
            Записатися
          </Link>
        </Button>
      </div>
    </li>
  );
}

function CategorySection({ category }: { category: ServiceCategory }) {
  return (
    <section
      id={sectionId(category.slug)}
      aria-labelledby={`${category.slug}-title`}
      className="scroll-mt-36 lg:scroll-mt-40"
    >
      <h2 id={`${category.slug}-title`} className="text-2xl font-bold lg:text-[2rem]">
        {category.name}
      </h2>
      <ul className="mt-4 border-t border-ink">
        {category.services.map((s) => (
          <ServiceRow key={s.slug} service={s} />
        ))}
      </ul>
    </section>
  );
}

/** Скелетон за структурою сторінки: стрічка табів, 3 категорії × 4 рядки (docs/spec.md, M1, «Стани»). */
export function ServicesSkeleton() {
  return (
    <div aria-hidden data-testid="services-skeleton">
      <div className="flex gap-2 overflow-hidden border-b border-line py-2">
        {['w-28', 'w-14', 'w-20', 'w-20', 'w-16'].map((w, i) => (
          <Skeleton key={i} className={`h-12 shrink-0 rounded-md ${w}`} />
        ))}
      </div>
      <div className="mt-8 flex flex-col gap-12">
        {[0, 1, 2].map((c) => (
          <div key={c}>
            <Skeleton className="h-8 w-40" />
            <ul className="mt-4 border-t border-line">
              {[0, 1, 2, 3].map((r) => (
                <li key={r} className={ROW}>
                  <Skeleton className={cn(CELL.name, 'h-6 w-4/5')} />
                  <Skeleton className={cn(CELL.price, 'h-6 w-20')} />
                  <Skeleton className={cn(CELL.description, 'h-4 w-full max-w-md')} />
                  <Skeleton className={cn(CELL.duration, 'row-start-3 h-5 w-16')} />
                  <Skeleton className={cn(CELL.action, 'row-start-3 h-12 w-32 rounded-md')} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

function Catalog({ categories }: { categories: ServiceCategory[] }) {
  const tabsRef = useRef<HTMLDivElement>(null);
  const ids = categories.map((c) => sectionId(c.slug));
  const { activeId, select } = useAnchorSpy(ids, tabsRef);

  // Посилання /services#brakes: дані приходять після першого рендеру, тому браузер сам не прокрутить.
  useEffect(() => {
    const hash = decodeURIComponent(window.location.hash.slice(1));
    if (hash && ids.includes(hash)) select(hash, { instant: true });
    // Лише один раз після появи даних.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div
        ref={tabsRef}
        className="sticky top-16 z-30 -mx-4 border-b border-line bg-paper px-4 py-2 sm:-mx-6 sm:px-6 lg:top-20 lg:mx-0 lg:px-0"
      >
        <AnchorTabs
          label="Категорії послуг"
          items={categories.map((c) => ({ id: sectionId(c.slug), label: c.name }))}
          activeId={activeId}
          onSelect={select}
        />
      </div>
      <div className="mt-8 flex flex-col gap-12 lg:gap-16">
        {categories.map((c) => (
          <CategorySection key={c.slug} category={c} />
        ))}
      </div>
      {/* Примітка — лише під цінами: у порожньому стані й помилці цін на екрані немає. */}
      <p className="mt-8 text-base font-semibold lg:mt-12">{PRICE_NOTE}</p>
    </>
  );
}

/**
 * Прайс /services: таби категорій (липкі під шапкою) і рядки послуг. Чотири стани — QueryView:
 * скелетон, порожньо → телефон, помилка → інлайн-блок з повтором на місці списку (AC-M0-03).
 */
export function ServicesCatalog() {
  const query = useServices();
  return (
    <div data-testid="services-catalog">
      <QueryView
        query={query}
        skeleton={<ServicesSkeleton />}
        isEmpty={(d) => d.categories.length === 0}
        empty={<ServicesEmpty />}
      >
        {(data) => <Catalog categories={data.categories} />}
      </QueryView>
    </div>
  );
}
