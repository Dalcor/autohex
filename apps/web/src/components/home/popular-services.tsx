'use client';

import type { Service, ServicesResponse } from '@autohex/contracts';
import { PRICE_NOTE } from '@/components/services/price-note';
import { useServices } from '@/components/services/use-services';
import { ServicesEmpty } from '@/components/services/services-empty';
import { LinkCard } from '@/components/ui/link-card';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDuration, formatServicePrice } from '@/lib/format';
import { bookingUrl } from '@/lib/site';

const GRID = 'grid border-t border-ink lg:grid-cols-2 lg:gap-x-12';

/** Скелетон 6 рядків тієї самої висоти, що LinkCard: назва, тривалість, ціна, місце під стрілку. */
function PopularSkeleton() {
  return (
    <div aria-hidden data-testid="popular-skeleton" className={GRID}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="flex min-h-16 items-start gap-4 border-b border-line py-4">
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-6 w-20" />
          <span className="size-5 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Скільки послуг показати, якщо жодна не позначена популярною. */
const FALLBACK_COUNT = 6;

/**
 * Послуги для блоку: з isPopular, а якщо таких немає — перші за порядком прайсу (D-108),
 * щоб головна не казала «Послуги оновлюються», коли прайс насправді є.
 */
export function pickPopular(data: ServicesResponse): Service[] {
  const all = data.categories.flatMap((c) => c.services);
  const popular = all.filter((s) => s.isPopular);
  return popular.length ? popular : all.slice(0, FALLBACK_COUNT);
}

/**
 * «Популярні послуги» на головній (AC-M1-05): послуги з isPopular з GET /services.
 * Рядок веде в запис з цією послугою; той самий кеш, що й сторінка /services.
 * Порожній стан — лише коли каталог порожній.
 */
export function PopularServices() {
  const query = useServices();
  return (
    <div data-testid="popular-services">
      <QueryView
        query={query}
        skeleton={<PopularSkeleton />}
        errorMessage="Не вдалося завантажити ціни. Спробуйте ще раз."
        isEmpty={(d) => pickPopular(d).length === 0}
        empty={<ServicesEmpty />}
      >
        {(data) => (
          <>
            <div className={GRID}>
              {pickPopular(data).map((s) => (
                <LinkCard
                  key={s.slug}
                  href={bookingUrl({ services: [s.slug] })}
                  title={s.name}
                  meta={`≈ ${formatDuration(s.durationMin)}`}
                  aside={formatServicePrice(s)}
                />
              ))}
            </div>
            {/* Примітка лише під цінами; гарантія і погодження допрацювань — з дизайн-проби головної. */}
            <p className="mt-6 max-w-[68ch] text-sm text-ink-muted">
              {PRICE_NOTE} Гарантія на&nbsp;роботу 6&nbsp;місяців. Якщо знайдемо ще несправність,
              спершу погодимо ремонт і ціну телефоном.
            </p>
          </>
        )}
      </QueryView>
    </div>
  );
}
