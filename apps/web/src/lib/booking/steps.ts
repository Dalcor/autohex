import { bookingDetailsSchema, type BookingDetailsInput } from '@autohex/contracts';

/** Кроки майстра запису в порядку проходження (docs/spec.md, M3). Крок — у query `?step=`. */
export const STEPS = ['branch', 'services', 'time', 'details', 'review'] as const;
export type StepId = (typeof STEPS)[number];

export const STEP_TITLES: Record<StepId, string> = {
  branch: 'Філія',
  services: 'Послуги',
  time: 'Дата і час',
  details: 'Авто і контакти',
  review: 'Перевірка',
};

export function isStepId(v: string | null | undefined): v is StepId {
  return (STEPS as readonly string[]).includes(v ?? '');
}

export function stepIndex(step: StepId): number {
  return STEPS.indexOf(step);
}

export function prevStep(step: StepId): StepId | null {
  return STEPS[stepIndex(step) - 1] ?? null;
}

export function nextStep(step: StepId): StepId | null {
  return STEPS[stepIndex(step) + 1] ?? null;
}

/** Що вже обрано в майстрі (частина стану Zustand). */
export type DraftChoice = {
  branchSlug: string | null;
  serviceSlugs: readonly string[];
  startsAt: string | null;
  details: BookingDetailsInput;
};

export function isStepDone(step: StepId, d: DraftChoice): boolean {
  switch (step) {
    case 'branch':
      return Boolean(d.branchSlug);
    case 'services':
      return d.serviceSlugs.length > 0;
    case 'time':
      return Boolean(d.startsAt);
    case 'details':
      return bookingDetailsSchema.safeParse(d.details).success;
    case 'review':
      return false;
  }
}

/** Перший крок, дані для якого ще не обрані (docs/spec.md, M3 «Вхідні параметри»). */
export function firstMissingStep(d: DraftChoice): StepId {
  return STEPS.find((s) => !isStepDone(s, d)) ?? 'review';
}

/** Чи можна стояти на кроці: усі попередні мають бути заповнені. */
export function canOpenStep(step: StepId, d: DraftChoice): boolean {
  return stepIndex(step) <= stepIndex(firstMissingStep(d));
}

export function stepUrl(step: StepId): string {
  return `/booking?step=${step}`;
}

/**
 * Перехід між кроками майстра без запиту до сервера (D-324): крок живе лише в адресі, а сторінка /booking
 * та сама, тож нативний `history.pushState`/`replaceState` — App Router синхронізує його з `useSearchParams`.
 * `router.push` тягнув би RSC-відповідь і без мережі відкривав би сторінку помилки браузера.
 * Кнопки браузера «Назад»/«Вперед», перезавантаження й посилання `?step=` працюють як зі звичайною адресою.
 */
export function goToStep(step: StepId, mode: 'push' | 'replace' = 'push'): void {
  const url = stepUrl(step);
  if (mode === 'replace') {
    window.history.replaceState(null, '', url);
    return;
  }
  window.history.pushState(null, '', url);
  // Новий крок — з початку сторінки, як після звичайного переходу.
  window.scrollTo({ top: 0 });
}
