'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryView } from '@/components/ui/query-view';
import { BRANCHES_EMPTY, BRANCHES_LOAD_ERROR, branchesQuery } from '@/lib/branches';
import { contactPhone } from '@/lib/site';
import { branchBookAction, useNearestSlots } from '@/lib/use-nearest-slots';
import { BranchRow, BranchRowsSkeleton } from './branch-row';

/** Порожній стан філій: одне речення і одна дія — записатися телефоном. */
export function BranchesEmpty() {
  return (
    <EmptyState
      message={`${BRANCHES_EMPTY} Поки що запишіться телефоном.`}
      action={
        <Button asChild variant="secondary">
          <a href={contactPhone.href}>Подзвонити {contactPhone.display}</a>
        </Button>
      }
    />
  );
}

/**
 * Сторінка /branches: усі активні філії з розкривним графіком (docs/spec.md, M2 «UI») і кнопкою
 * з найближчим вільним часом філії (D-043) і фото філії (D-721).
 */
export function BranchesList() {
  const query = useQuery(branchesQuery);
  const states = useNearestSlots(query.data ?? []);
  return (
    <div data-testid="branches-list">
      <QueryView
        query={query}
        skeleton={<BranchRowsSkeleton photo />}
        isEmpty={(list) => list.length === 0}
        empty={<BranchesEmpty />}
        errorMessage={BRANCHES_LOAD_ERROR}
      >
        {(branches) => (
          <ul className="border-t border-ink">
            {branches.map((b, i) => (
              <BranchRow
                key={b.slug}
                branch={b}
                title={b.name}
                heading="h2"
                schedule="week"
                photo={i === 0 ? 'eager' : 'lazy'}
                book={branchBookAction(b.slug, states.get(b.slug))}
              />
            ))}
          </ul>
        )}
      </QueryView>
    </div>
  );
}
