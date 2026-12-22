'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BranchStatus } from '@/components/branches/branch-row';
import { BranchesEmpty } from '@/components/branches/branches-list';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { BRANCHES_LOAD_ERROR, branchesQuery, formatWeekHours } from '@/lib/branches';
import { useBookingDraft } from '@/lib/booking/store';
import { selectionSummary } from '@/lib/booking/totals';
import { cn } from '@/lib/cn';
import { WizardBar } from './wizard-bar';
import type { StepProps } from './step-props';
import { CallInstead } from './call-instead';
import { useDraftData } from './use-draft-data';

function BranchOptionsSkeleton() {
  return (
    <div aria-hidden data-testid="branch-options-skeleton" className="grid gap-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-4 rounded-md border-2 border-line bg-surface p-4">
          <Skeleton className="mt-1 size-5 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-5 w-64 max-w-full" />
            <Skeleton className="h-5 w-40" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Крок 1 «Філія»: радіокартки з адресою, статусом на сьогодні і графіком (docs/spec.md, M3). */
export function StepBranch({ onNext }: StepProps) {
  const query = useQuery(branchesQuery);
  const branchSlug = useBookingDraft((s) => s.branchSlug);
  const setBranch = useBookingDraft((s) => s.setBranch);
  const [error, setError] = useState<string | null>(null);
  // Послуги вже обрані з посилання (/services, симптом): показуємо їх у панелі одразу (F-01, крок 5).
  const { services: chosenServices, servicesState } = useDraftData();
  const serviceCount = useBookingDraft((s) => s.serviceSlugs.length);
  // Підсумок лише з повними даними: поки каталог вантажиться чи не вдався, суми не показуємо.
  const summary =
    servicesState.status === 'ok' && chosenServices.length === serviceCount
      ? selectionSummary(chosenServices)
      : null;

  return (
    <>
      <QueryView
        query={query}
        skeleton={<BranchOptionsSkeleton />}
        isEmpty={(list) => list.length === 0}
        empty={<BranchesEmpty />}
        errorMessage={BRANCHES_LOAD_ERROR}
        errorActions={<CallInstead />}
      >
        {(branches) => (
          <fieldset>
            <legend className="sr-only">Оберіть філію</legend>
            <div className="grid gap-2">
              {branches.map((b) => {
                const active = branchSlug === b.slug;
                return (
                  <label
                    key={b.slug}
                    data-testid={`branch-option-${b.slug}`}
                    className={cn(
                      'flex cursor-pointer gap-4 rounded-md border-2 bg-surface p-4',
                      'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                      active ? 'border-ink' : 'border-line-strong hover:border-ink',
                    )}
                  >
                    <input
                      type="radio"
                      name="branch"
                      value={b.slug}
                      checked={active}
                      onChange={() => {
                        setBranch(b.slug);
                        setError(null);
                      }}
                      className="mt-1 size-5 shrink-0 accent-ink"
                    />
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="text-lg font-semibold">{b.name}</span>
                      <span>{b.address}</span>
                      <BranchStatus branch={b} />
                      <span className="text-sm text-ink-muted">{formatWeekHours(b.hours)}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </QueryView>
      <WizardBar
        summary={
          summary && (
            <p data-testid="services-summary" className="font-semibold">
              {summary}
            </p>
          )
        }
        error={error}
        primaryDisabled={query.isError}
        onPrimary={() => (branchSlug ? onNext() : setError('Оберіть філію.'))}
      />
    </>
  );
}
