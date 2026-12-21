'use client';

import { useQuery } from '@tanstack/react-query';
import { BranchRow, BranchRowsSkeleton } from '@/components/branches/branch-row';
import { BranchesEmpty } from '@/components/branches/branches-list';
import { QueryView } from '@/components/ui/query-view';
import { BRANCHES_LOAD_ERROR, branchDistrict, branchesQuery } from '@/lib/branches';
import { bookingUrl, nearestSlots } from '@/lib/site';

/** «12:30» для сьогодні, «завтра 08:00» для інших днів. */
function slotButtonLabel(label: string): string {
  const [day, time] = label.split(', ');
  return day === 'сьогодні' ? (time ?? label) : `${day} ${time ?? ''}`.trim();
}

/**
 * Секція «Філії» на головній: дані й статус на зараз — з GET /branches.
 * Кнопка запису на найближчий час поки з демо-слотів; справжні слоти дає M3 (AC-M0-09).
 */
export function HomeBranches() {
  const query = useQuery(branchesQuery);
  return (
    <div data-testid="home-branches" className="mt-6">
      <QueryView
        query={query}
        skeleton={<BranchRowsSkeleton />}
        isEmpty={(list) => list.length === 0}
        empty={<BranchesEmpty />}
        errorMessage={BRANCHES_LOAD_ERROR}
      >
        {(branches) => (
          <ul className="border-t border-ink">
            {branches.map((b) => {
              const slot = nearestSlots.find((s) => s.branchSlug === b.slug);
              return (
                <BranchRow
                  key={b.slug}
                  branch={b}
                  title={branchDistrict(b.name)}
                  book={
                    slot
                      ? {
                          href: bookingUrl({ branch: b.slug, slot: slot.startsAt }),
                          label: `Записатися на ${slotButtonLabel(slot.label)}`,
                        }
                      : { href: bookingUrl({ branch: b.slug }), label: 'Записатися сюди' }
                  }
                />
              );
            })}
          </ul>
        )}
      </QueryView>
    </div>
  );
}
