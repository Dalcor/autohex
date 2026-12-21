'use client';

import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryView } from '@/components/ui/query-view';
import { BRANCHES_EMPTY, BRANCHES_LOAD_ERROR, branchesQuery } from '@/lib/branches';
import { bookingUrl, contactPhone } from '@/lib/site';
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

/** Сторінка /branches: усі активні філії з розкривним графіком (docs/spec.md, M2 «UI»). */
export function BranchesList() {
  const query = useQuery(branchesQuery);
  return (
    <div data-testid="branches-list">
      <QueryView
        query={query}
        skeleton={<BranchRowsSkeleton />}
        isEmpty={(list) => list.length === 0}
        empty={<BranchesEmpty />}
        errorMessage={BRANCHES_LOAD_ERROR}
      >
        {(branches) => (
          <ul className="border-t border-ink">
            {branches.map((b) => (
              <BranchRow
                key={b.slug}
                branch={b}
                title={b.name}
                heading="h2"
                schedule="week"
                book={{ href: bookingUrl({ branch: b.slug }), label: 'Записатися сюди' }}
              />
            ))}
          </ul>
        )}
      </QueryView>
    </div>
  );
}
