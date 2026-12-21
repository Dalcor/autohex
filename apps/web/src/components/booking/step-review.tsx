'use client';

import {
  apiMessages,
  bookingDetailsSchema,
  formatKyivDateTime,
  formatUaPhone,
  IDEMPOTENCY_KEY_HEADER,
  type CreateBookingInput,
  type CreateBookingResponse,
} from '@autohex/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { PRICE_NOTE } from '@/components/services/price-note';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch, ApiRequestError } from '@/lib/api';
import { useBookingDraft } from '@/lib/booking/store';
import { goToStep, type StepId } from '@/lib/booking/steps';
import { formatTotal, totalMinutes } from '@/lib/booking/totals';
import { formatDuration, formatServicePrice } from '@/lib/format';
import { slotsQueryKey } from '@/lib/slots';
import type { StepProps } from './step-props';
import { StepLink } from './step-link';
import { combinedState, useDraftData } from './use-draft-data';
import { WizardBar } from './wizard-bar';

/**
 * Рядок зведення: що обрано + «Змінити» на свій крок. На мобільному «Змінити» стоїть у рядку заголовка
 * (не окремим рядком), на ≥ sm — праворуч від вмісту.
 */
function Row({ title, step, children }: { title: string; step: StepId; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-start gap-x-4 border-b border-line py-4 sm:grid-cols-[12rem_1fr_auto] sm:gap-x-6">
      <dt className="flex min-h-12 items-center font-semibold sm:min-h-0">{title}</dt>
      {/* wrap-anywhere: довгий email чи слово в коментарі переноситься, а не дає прокрутку на 360 px. */}
      <dd className="col-span-2 row-start-2 min-w-0 wrap-anywhere sm:col-span-1 sm:col-start-2 sm:row-start-1">
        {children}
      </dd>
      <dd className="col-start-2 row-start-1 sm:col-start-3">
        <StepLink
          step={step}
          aria-label={`Змінити: ${title.toLocaleLowerCase('uk')}`}
          className="flex min-h-12 items-center font-semibold underline underline-offset-4 sm:-mt-3"
        >
          Змінити
        </StepLink>
      </dd>
    </div>
  );
}

/** Скелетон зведення: ті самі 5 рядків, поки вантажаться філія і послуги. */
function ReviewSkeleton() {
  return (
    <div aria-hidden data-testid="review-skeleton" className="border-t border-ink">
      {[2, 2, 3, 1, 2].map((lines, i) => (
        <div
          key={i}
          className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 border-b border-line py-4 sm:grid-cols-[12rem_1fr_auto] sm:gap-x-6"
        >
          <Skeleton className="h-6 w-28" />
          <div className="col-span-2 row-start-2 flex flex-col gap-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">
            {Array.from({ length: lines }, (_, j) => (
              <Skeleton
                key={j}
                className={j === 0 ? 'h-6 w-64 max-w-full' : 'h-5 w-48 max-w-full'}
              />
            ))}
          </div>
          <Skeleton className="col-start-2 row-start-1 h-6 w-20 sm:col-start-3" />
        </div>
      ))}
    </div>
  );
}

/** Текст помилки відправки над кнопкою: мережа — про інтернет, решта — людський текст з API. */
function submitErrorText(e: unknown): string {
  if (e instanceof ApiRequestError) {
    if (e.code === 'NETWORK') return apiMessages.network;
    return e.message;
  }
  return apiMessages.internal;
}

/**
 * Крок 5 «Перевірка» (docs/spec.md, M3): зведення і «Підтвердити запис». Поки йде запит — «Надсилаємо…»,
 * кнопка неактивна; той самий Idempotency-Key для повторів (AC-M3-12). Помилка — над кнопкою, дані на місці
 * (AC-M3-11). 409 на зайнятий час — перехід на «Дата і час» з підсвіченими найближчими вільними (AC-M3-06).
 */
export function StepReview({ onBack }: StepProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const draft = useBookingDraft();
  const { branch, services, branchState, servicesState } = useDraftData();
  const dataState = combinedState(branchState, servicesState);
  // Дані завантажились, але обраної філії чи послуги в них уже немає (вимкнули, поки клієнт заповнював).
  const missing =
    dataState.status === 'ok' && (!branch || services.length < draft.serviceSlugs.length);
  const ready = dataState.status === 'ok' && !missing;
  const [error, setError] = useState<string | null>(null);
  const details = bookingDetailsSchema.safeParse(draft.details);

  const mutation = useMutation({
    mutationFn: ({ body, key }: { body: CreateBookingInput; key: string }) =>
      apiFetch<CreateBookingResponse>('/bookings', {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { [IDEMPOTENCY_KEY_HEADER]: key },
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['slots'] });
      router.push(`/booking/success?token=${encodeURIComponent(res.publicToken)}`);
    },
    onError: (e, { body }) => {
      if (e instanceof ApiRequestError && e.code === 'CONFLICT' && e.fields.startsAt) {
        useBookingDraft.getState().setNotice({ message: e.message, after: body.startsAt });
        useBookingDraft.getState().setSlot(null);
        void queryClient.invalidateQueries({ queryKey: slotsQueryKey(body.branchSlug) });
        goToStep('time');
        return;
      }
      setError(submitErrorText(e));
    },
  });

  const submit = () => {
    if (mutation.isPending || !ready) return;
    if (!draft.branchSlug || !draft.startsAt || !draft.serviceSlugs.length) return;
    setError(null);
    const key = useBookingDraft.getState().ensureIdempotencyKey();
    mutation.mutate({
      key,
      body: {
        branchSlug: draft.branchSlug,
        serviceSlugs: draft.serviceSlugs,
        startsAt: draft.startsAt,
        ...draft.details,
      },
    });
  };

  const d = details.success ? details.data : null;
  const car = d ? [`${d.car.make} ${d.car.model}`, d.car.year, d.car.plate].filter(Boolean) : [];

  return (
    <>
      {dataState.status === 'pending' && <ReviewSkeleton />}
      {dataState.status === 'error' && (
        <InlineError
          message={dataState.message}
          retrying={dataState.retrying}
          onRetry={dataState.retry}
        />
      )}
      {missing && (
        <InlineError
          message="Обраної філії або послуги вже немає в переліку. Змініть вибір, щоб записатися."
          actions={
            <Button asChild variant="secondary">
              <StepLink step={branch ? 'services' : 'branch'}>Змінити вибір</StepLink>
            </Button>
          }
        />
      )}
      {ready && (
        <dl data-testid="booking-review" className="border-t border-ink">
          <Row title="Філія" step="branch">
            <p className="font-semibold">{branch?.name}</p>
            <p className="text-ink-muted">{branch?.address}</p>
          </Row>
          <Row title="Дата і час" step="time">
            <p className="font-semibold">
              {draft.startsAt ? formatKyivDateTime(new Date(draft.startsAt)) : ''}
            </p>
            <p className="text-ink-muted">Час приїзду авто</p>
          </Row>
          <Row title="Послуги" step="services">
            <ul className="flex flex-col gap-2">
              {services.map((s) => (
                <li key={s.slug} className="flex items-start justify-between gap-4">
                  <span>{s.name}</span>
                  <span className="shrink-0 font-semibold">{formatServicePrice(s)}</span>
                </li>
              ))}
              <li className="flex items-start justify-between gap-4 border-t border-line pt-2 font-bold">
                <span>Разом</span>
                <span className="shrink-0">{formatTotal(services)}</span>
              </li>
            </ul>
            <p className="mt-2 text-sm text-ink-muted">
              Близько {formatDuration(totalMinutes(services))}. {PRICE_NOTE}
            </p>
          </Row>
          <Row title="Авто" step="details">
            <p>{car.join(', ')}</p>
            {d?.comment && <p className="mt-1 text-ink-muted">{d.comment}</p>}
          </Row>
          <Row title="Контакти" step="details">
            <p>{d?.customer.name}</p>
            <p>{d ? formatUaPhone(d.customer.phone) : ''}</p>
            {d?.customer.email && <p className="text-ink-muted">{d.customer.email}</p>}
          </Row>
        </dl>
      )}
      <p className="mt-6 max-w-[68ch] text-ink-muted">
        Адміністратор зателефонує протягом 30 хвилин у робочий час, щоб підтвердити запис.
      </p>
      <WizardBar
        summary={
          ready && (
            <p data-testid="review-total" className="font-semibold lg:hidden">
              Разом {formatTotal(services)}
            </p>
          )
        }
        error={error}
        onBack={onBack}
        primaryLabel="Підтвердити запис"
        primaryDisabled={!ready}
        loading={mutation.isPending}
        onPrimary={submit}
      />
    </>
  );
}
