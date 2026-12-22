'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { STEP_TITLES, STEPS, stepIndex, type StepId } from '@/lib/booking/steps';
import { cn } from '@/lib/cn';
import { DraftSummary } from './draft-summary';

/**
 * Каркас кроку: «Крок 3 з 5», шкала з 5 відрізків (на мобільному), заголовок кроку; праворуч на десктопі —
 * «Ваш запис» (крім «Перевірки»).
 * Після переходу на інший крок фокус переходить на заголовок — скрінрідер читає, де клієнт.
 */
export function WizardLayout({
  step,
  children,
  lead,
}: {
  step: StepId;
  children: ReactNode;
  /** Рядок під заголовком: контекст кроку («AutoHex Оболонь, просп. Степана Бандери, 15»). */
  lead?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [step]);

  const n = stepIndex(step) + 1;
  return (
    <main className="mx-auto w-full max-w-page flex-1 px-4 pt-6 sm:px-6 lg:px-12 lg:pt-12 xl:px-0">
      <div className="lg:grid lg:grid-cols-12 lg:gap-6">
        <div className="flex min-w-0 flex-col lg:col-span-8">
          <p className="text-sm font-medium text-ink-muted">
            Крок {n} з {STEPS.length}
          </p>
          {/* На lg послідовність кроків показує «Ваш запис» праворуч — шкала там була б другим індикатором. */}
          <div aria-hidden className="mt-2 grid grid-cols-5 gap-2 lg:hidden">
            {STEPS.map((s, i) => (
              <span key={s} className={cn('h-1 rounded-sm', i < n ? 'bg-ink' : 'bg-line')} />
            ))}
          </div>
          <h1
            ref={heading}
            tabIndex={-1}
            className="mt-4 text-[1.75rem] leading-tight font-bold outline-none lg:text-[2.5rem]"
          >
            {STEP_TITLES[step]}
          </h1>
          {lead && <div className="mt-2 text-ink-muted">{lead}</div>}
          <div className="mt-6 flex flex-1 flex-col lg:mt-8">{children}</div>
        </div>
        {/* На «Перевірці» основна колонка вже і є зведенням — бічна панель лише дублювала б її. */}
        <aside className={cn('hidden lg:col-span-4', step !== 'review' && 'lg:block')}>
          <div className="sticky top-28">
            <DraftSummary current={step} />
          </div>
        </aside>
      </div>
    </main>
  );
}
