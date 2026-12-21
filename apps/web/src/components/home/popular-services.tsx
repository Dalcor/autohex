'use client';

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

/**
 * «Популярні послуги» на головній (AC-M1-05): послуги з isPopular з GET /services.
 * Рядок веде в запис з цією послугою; той самий кеш, що й сторінка /services.
 */
export function PopularServices() {
  const query = useServices();
  return (
    <div data-testid="popular-services">
      <QueryView
        query={query}
        skeleton={<PopularSkeleton />}
        errorMessage="Не вдалося завантажити ціни. Спробуйте ще раз."
        isEmpty={(d) => !d.categories.some((c) => c.services.some((s) => s.isPopular))}
        empty={<ServicesEmpty />}
      >
        {(data) => (
          <div className={GRID}>
            {data.categories
              .flatMap((c) => c.services)
              .filter((s) => s.isPopular)
              .map((s) => (
                <LinkCard
                  key={s.slug}
                  href={bookingUrl({ services: [s.slug] })}
                  title={s.name}
                  meta={`≈ ${formatDuration(s.durationMin)}`}
                  aside={formatServicePrice(s)}
                />
              ))}
          </div>
        )}
      </QueryView>
    </div>
  );
}
