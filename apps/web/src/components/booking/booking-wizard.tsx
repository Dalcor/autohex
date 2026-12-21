'use client';

import { bookingMessages } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useServices } from '@/components/services/use-services';
import { branchesQuery } from '@/lib/branches';
import { parseEntryParams, type EntryParams } from '@/lib/booking/entry';
import { emptyDetails, useBookingDraft, type BookingDraft } from '@/lib/booking/store';
import {
  canOpenStep,
  firstMissingStep,
  isStepId,
  nextStep,
  prevStep,
  stepUrl,
  type StepId,
} from '@/lib/booking/steps';
import { isSlotFree, slotsQuery } from '@/lib/slots';
import { StepBranch } from './step-branch';
import { StepDetails } from './step-details';
import { StepReview } from './step-review';
import { StepServices } from './step-services';
import { StepTime } from './step-time';
import { WizardLayout } from './wizard-layout';
import { WizardSkeleton } from './wizard-skeleton';

/** Стан майстра читається з sessionStorage лише в браузері: до того — скелетон. */
function useDraftHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useBookingDraft.persist.onFinishHydration(() => setHydrated(true));
    // Щоразу перечитуємо sessionStorage: це джерело правди між вкладками кроків і перезавантаженнями.
    void useBookingDraft.persist.rehydrate();
    return unsub;
  }, []);
  return hydrated;
}

/**
 * Перевіряє параметри посилання (`branch`, `service`, `slot`, `symptom`) за даними API і віддає
 * початковий стан майстра. Невідомі філії й послуги тихо відкидаються; зайнятий або минулий слот —
 * повідомлення на кроці «Дата і час» (docs/spec.md, M3 «Вхідні параметри»). Якщо дані не завантажились,
 * значення лишаються як є — відповідний крок сам покаже помилку з повтором.
 */
function EntryResolver({
  entry,
  onResolved,
}: {
  entry: EntryParams;
  onResolved: (draft: Partial<BookingDraft>) => void;
}) {
  const branches = useQuery(branchesQuery);
  const services = useServices();
  const branchKnown = branches.isSuccess
    ? branches.data.some((b) => b.slug === entry.branch)
    : Boolean(entry.branch);
  const needSlots = Boolean(entry.slot && entry.branch && branchKnown);
  const slots = useQuery({ ...slotsQuery(entry.branch ?? ''), enabled: needSlots });
  const done = useRef(false);

  const ready = !branches.isPending && !services.isPending && (!needSlots || !slots.isPending);

  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const catalog = services.data?.categories.flatMap((c) => c.services.map((s) => s.slug));
    const serviceSlugs = catalog
      ? entry.services.filter((s) => catalog.includes(s))
      : entry.services;
    const branchSlug = entry.branch && branchKnown ? entry.branch : null;
    let startsAt: string | null = null;
    let notice: BookingDraft['notice'] = null;
    if (entry.slot && branchSlug) {
      if (slots.isError || (slots.data && isSlotFree(slots.data.days, entry.slot))) {
        startsAt = entry.slot;
      } else {
        notice = { message: bookingMessages.slotFromLinkTaken, after: entry.slot };
      }
    }
    const details = emptyDetails();
    if (entry.symptomText) details.comment = entry.symptomText;
    onResolved({ branchSlug, serviceSlugs, startsAt, notice, details });
  }, [ready, entry, branchKnown, services.data, slots.data, slots.isError, onResolved]);

  return <WizardSkeleton />;
}

const STEP_COMPONENTS = {
  branch: StepBranch,
  services: StepServices,
  time: StepTime,
  details: StepDetails,
  review: StepReview,
} satisfies Record<StepId, unknown>;

/**
 * Майстер запису `/booking` (docs/spec.md, M3): один URL, крок у `?step=`. Без `step` — новий запис:
 * параметри посилання перевіряються, і майстер відкривається на першому кроці, дані для якого ще не обрані.
 * Крок, до якого ще рано (немає попередніх даних), замінюється на перший незаповнений.
 */
export function BookingWizard() {
  const router = useRouter();
  const sp = useSearchParams();
  const hydrated = useDraftHydrated();
  const draft = useBookingDraft();
  const stepParam = sp.get('step');
  const query = sp.toString();
  const entry = useMemo(() => parseEntryParams(new URLSearchParams(query)), [query]);

  const onResolved = useCallback(
    (init: Partial<BookingDraft>) => {
      useBookingDraft.getState().startFresh(init);
      router.replace(stepUrl(firstMissingStep(useBookingDraft.getState())));
    },
    [router],
  );

  const requested: StepId | null = isStepId(stepParam) ? stepParam : null;
  const allowed = requested !== null && canOpenStep(requested, draft);

  useEffect(() => {
    if (!hydrated || stepParam === null) return;
    if (!allowed) router.replace(stepUrl(firstMissingStep(useBookingDraft.getState())));
  }, [hydrated, stepParam, allowed, router]);

  if (!hydrated) return <WizardSkeleton />;
  if (stepParam === null) {
    // Ключ — рядок запиту: інше посилання на /booking — новий запуск перевірки.
    return <EntryResolver key={query} entry={entry} onResolved={onResolved} />;
  }
  if (!requested || !allowed) return <WizardSkeleton />;

  const Step = STEP_COMPONENTS[requested];
  const prev = prevStep(requested);
  const next = nextStep(requested);
  return (
    <WizardLayout step={requested}>
      <Step
        key={requested}
        onNext={() => next && router.push(stepUrl(next))}
        onBack={prev ? () => router.push(stepUrl(prev)) : undefined}
      />
    </WizardLayout>
  );
}
