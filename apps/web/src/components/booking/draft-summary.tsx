'use client';

import { formatKyivDateTime } from '@autohex/contracts';
import { STEP_TITLES, STEPS, canOpenStep, stepIndex, type StepId } from '@/lib/booking/steps';
import { useBookingDraft } from '@/lib/booking/store';
import { formatTotal } from '@/lib/booking/totals';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { StepLink } from './step-link';
import { combinedState, useDraftData } from './use-draft-data';

/**
 * «Ваш запис» праворуч від кроку на десктопі: послідовність з 5 кроків (номери — справжня послідовність)
 * з уже обраним; пройдені кроки — посилання, щоб змінити вибір.
 */
export function DraftSummary({ current }: { current: StepId }) {
  const draft = useBookingDraft();
  const { branch, services, branchState, servicesState } = useDraftData();
  const dataState = combinedState(branchState, servicesState);
  // Поки філія чи послуги вантажаться — скелетон на місці їхніх значень, а не порожнеча чи «безкоштовно».
  const loadingStep: Partial<Record<StepId, boolean>> = {
    branch: Boolean(draft.branchSlug) && branchState.status === 'pending',
    services: draft.serviceSlugs.length > 0 && servicesState.status === 'pending',
  };
  const allServices = services.length > 0 && services.length === draft.serviceSlugs.length;
  // Каталог завантажився, а обраної філії чи послуги в ньому вже немає — кажемо прямо, а не мовчимо.
  const branchGone = Boolean(draft.branchSlug) && branchState.status === 'ok' && !branch;
  const servicesGone =
    draft.serviceSlugs.length > 0 && servicesState.status === 'ok' && !allServices;
  const values: Record<StepId, string | null> = {
    branch: branchGone ? 'Цієї філії вже немає. Оберіть іншу.' : (branch?.name ?? null),
    services: servicesGone
      ? 'Частини обраних послуг уже немає. Змініть вибір.'
      : allServices
        ? `${services.map((s) => s.name).join(', ')}. Разом ${formatTotal(services)}`
        : null,
    time: draft.startsAt ? formatKyivDateTime(new Date(draft.startsAt)) : null,
    details:
      draft.details.car.make && draft.details.customer.name
        ? `${draft.details.car.make} ${draft.details.car.model}, ${draft.details.customer.name}`
        : null,
    review: null,
  };

  return (
    <section
      aria-labelledby="draft-summary-title"
      className="rounded-lg border border-line bg-surface p-6"
    >
      <h2 id="draft-summary-title" className="text-xl font-bold">
        Ваш запис
      </h2>
      {/* На кроках «Філія» і «Послуги» помилку тих самих запитів уже показує сам крок — не дублюємо. */}
      {dataState.status === 'error' && current !== 'branch' && current !== 'services' && (
        <div className="mt-4">
          <InlineError
            message={dataState.message}
            retrying={dataState.retrying}
            onRetry={dataState.retry}
          />
        </div>
      )}
      <ol className="mt-4 flex flex-col">
        {STEPS.map((step) => {
          const isCurrent = step === current;
          const reachable = canOpenStep(step, draft) && !isCurrent;
          const value = loadingStep[step] ? (
            <Skeleton className="ml-6 h-5 w-40" />
          ) : (
            values[step] && (
              <span className="pl-6 text-sm wrap-anywhere text-ink-muted group-hover:text-ink">
                {values[step]}
              </span>
            )
          );
          const title = (
            <span className="flex items-baseline gap-2">
              <span className="w-4 shrink-0 text-ink-muted">{stepIndex(step) + 1}</span>
              <span className={cn('font-semibold', isCurrent && 'underline underline-offset-4')}>
                {STEP_TITLES[step]}
              </span>
            </span>
          );
          return (
            <li
              key={step}
              aria-current={isCurrent ? 'step' : undefined}
              className="border-b border-line py-2 last:border-b-0"
            >
              {reachable ? (
                <StepLink step={step} className="group flex min-h-12 flex-col justify-center">
                  {title}
                  {value}
                </StepLink>
              ) : (
                <div
                  className={cn(
                    'flex min-h-12 flex-col justify-center',
                    !isCurrent && 'text-ink-muted',
                  )}
                >
                  {title}
                  {value}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
