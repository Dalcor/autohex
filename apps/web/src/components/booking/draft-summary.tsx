'use client';

import { formatKyivDateTime } from '@autohex/contracts';
import Link from 'next/link';
import {
  STEP_TITLES,
  STEPS,
  canOpenStep,
  stepIndex,
  stepUrl,
  type StepId,
} from '@/lib/booking/steps';
import { useBookingDraft } from '@/lib/booking/store';
import { formatTotal } from '@/lib/booking/totals';
import { cn } from '@/lib/cn';
import { useDraftData } from './use-draft-data';

/**
 * «Ваш запис» праворуч від кроку на десктопі: послідовність з 5 кроків (номери — справжня послідовність)
 * з уже обраним; пройдені кроки — посилання, щоб змінити вибір.
 */
export function DraftSummary({ current }: { current: StepId }) {
  const draft = useBookingDraft();
  const { branch, services } = useDraftData();
  const values: Record<StepId, string | null> = {
    branch: branch?.name ?? null,
    services: services.length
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
      <ol className="mt-4 flex flex-col">
        {STEPS.map((step) => {
          const isCurrent = step === current;
          const reachable = canOpenStep(step, draft) && !isCurrent;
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
                <Link href={stepUrl(step)} className="group flex min-h-12 flex-col justify-center">
                  {title}
                  {values[step] && (
                    <span className="pl-6 text-sm text-ink-muted group-hover:text-ink">
                      {values[step]}
                    </span>
                  )}
                </Link>
              ) : (
                <div
                  className={cn(
                    'flex min-h-12 flex-col justify-center',
                    !isCurrent && 'text-ink-muted',
                  )}
                >
                  {title}
                  {values[step] && (
                    <span className="pl-6 text-sm text-ink-muted">{values[step]}</span>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
