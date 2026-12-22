'use client';

import { bookingMessages, MAX_BOOKING_SERVICES, type Service } from '@autohex/contracts';
import { Check } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { ServicesEmpty } from '@/components/services/services-empty';
import { useServices } from '@/components/services/use-services';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { TextField } from '@/components/ui/text-field';
import { INSPECTION_SLUG } from '@/lib/booking/entry';
import { useBookingDraft } from '@/lib/booking/store';
import { selectionSummary } from '@/lib/booking/totals';
import { cn } from '@/lib/cn';
import { formatDuration, formatServicePrice } from '@/lib/format';
import type { StepProps } from './step-props';
import { CallInstead } from './call-instead';
import { useDraftData } from './use-draft-data';
import { WizardBar } from './wizard-bar';

/** Пошук без урахування регістру й різних апострофів («комп'ютерна» = «комп’ютерна»). */
function normalize(s: string): string {
  return s.toLocaleLowerCase('uk').replace(/['ʼ`]/g, '’').trim();
}

/**
 * Рядок-чекбокс: зона натискання — весь рядок. Від sm ціна стовпцем праворуч; на телефоні — під назвою й тривалістю,
 * щоб довга ціна («безкоштовно», «від 1 800 ₴») не стискала назву у вузьку колонку (D-746).
 */
function ServiceOption({
  service,
  title,
  meta,
  checked,
  onToggle,
}: {
  service: Service;
  title?: string;
  meta?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label
      data-testid={`service-option-${service.slug}`}
      className={cn(
        'flex min-h-16 cursor-pointer flex-wrap items-start gap-x-4 gap-y-1 border-b border-line py-4 sm:flex-nowrap',
        'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
      )}
    >
      <input type="checkbox" className="sr-only" checked={checked} onChange={onToggle} />
      <span
        aria-hidden
        className={cn(
          'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-sm border-2',
          checked ? 'border-ink bg-ink text-paper' : 'border-line-strong bg-surface',
        )}
      >
        {checked && <Check className="size-4" strokeWidth={3} />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span data-testid="service-title" className="font-semibold">
          {title ?? service.name}
        </span>
        <span className="text-sm text-ink-muted">
          {meta ?? `близько ${formatDuration(service.durationMin)}`}
        </span>
      </span>
      <span className="basis-full pl-10 font-semibold tabular sm:shrink-0 sm:basis-auto sm:pl-0 sm:text-right">
        {formatServicePrice(service)}
      </span>
    </label>
  );
}

function ServicesSkeleton() {
  return (
    <div aria-hidden data-testid="services-options-skeleton" className="flex flex-col gap-8">
      <Skeleton className="h-12 w-full rounded-md" />
      {[0, 1].map((g) => (
        <div key={g} className="flex flex-col">
          <Skeleton className="mb-2 h-7 w-40" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex min-h-16 items-start gap-4 border-b border-line py-4">
              <Skeleton className="size-6" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-24" />
              </div>
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Крок 2 «Послуги» (docs/spec.md, M3): пошук, чекбокси за категоріями, «Не знаю, потрібна діагностика»
 * і sticky-панель «Обрано 2: від 1 150 ₴, близько 1 год 15 хв» (AC-M3-10).
 */
export function StepServices({ onNext, onBack }: StepProps) {
  const query = useServices();
  const selected = useBookingDraft((s) => s.serviceSlugs);
  const toggle = useBookingDraft((s) => s.toggleService);
  const { services: chosen } = useDraftData();
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const searchId = useId();

  const term = normalize(search);
  const categories = useMemo(() => {
    // Огляд уже стоїть окремо у рамці «Не знаю, потрібна діагностика» — у списку категорій його не дублюємо.
    const all = (query.data?.categories ?? [])
      .map((c) => ({ ...c, services: c.services.filter((s) => s.slug !== INSPECTION_SLUG) }))
      .filter((c) => c.services.length > 0);
    if (!term) return all;
    return all
      .map((c) => ({
        ...c,
        services: c.services.filter(
          (s) => normalize(s.name).includes(term) || normalize(s.description ?? '').includes(term),
        ),
      }))
      .filter((c) => c.services.length > 0);
  }, [query.data, term]);

  const onToggle = (slug: string) => {
    if (!selected.includes(slug) && selected.length >= MAX_BOOKING_SERVICES) {
      setError(`${bookingMessages.servicesMax}.`);
      return;
    }
    toggle(slug);
    setError(null);
  };
  const summary = selectionSummary(chosen);

  return (
    <>
      <QueryView
        query={query}
        skeleton={<ServicesSkeleton />}
        isEmpty={(d) => d.categories.length === 0}
        empty={<ServicesEmpty />}
        errorMessage="Не вдалося завантажити послуги. Спробуйте ще раз."
        errorActions={<CallInstead />}
      >
        {(data) => {
          const inspection = data.categories
            .flatMap((c) => c.services)
            .find((s) => s.slug === INSPECTION_SLUG);
          return (
            <div className="flex flex-col gap-8">
              <TextField
                id={searchId}
                label="Пошук послуги"
                type="search"
                placeholder="Напр. колодки"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
              />

              {inspection && (
                // Рамка картки вже обводить рядок — власна нижня лінія рядка дала б подвійну.
                <div className="rounded-md border-2 border-ink bg-surface px-4 [&>label]:border-b-0">
                  <ServiceOption
                    service={inspection}
                    title="Не знаю, потрібна діагностика"
                    meta={`${inspection.name}, близько ${formatDuration(inspection.durationMin)}`}
                    checked={selected.includes(inspection.slug)}
                    onToggle={() => onToggle(inspection.slug)}
                  />
                </div>
              )}

              {categories.length === 0 ? (
                <EmptyState
                  message={`За запитом «${search.trim()}» нічого не знайшли. Оберіть «Не знаю, потрібна діагностика» — майстер підкаже.`}
                  action={
                    <Button variant="secondary" onClick={() => setSearch('')}>
                      Скинути пошук
                    </Button>
                  }
                />
              ) : (
                categories.map((c) => (
                  <fieldset key={c.slug} className="flex flex-col">
                    <legend className="mb-2 text-xl font-bold">{c.name}</legend>
                    <div className="border-t border-ink">
                      {c.services.map((s) => (
                        <ServiceOption
                          key={s.slug}
                          service={s}
                          checked={selected.includes(s.slug)}
                          onToggle={() => onToggle(s.slug)}
                        />
                      ))}
                    </div>
                  </fieldset>
                ))
              )}
            </div>
          );
        }}
      </QueryView>
      <WizardBar
        summary={
          summary ? (
            <p data-testid="services-summary" className="font-semibold">
              {summary}
            </p>
          ) : (
            // На телефоні — коротко, в один рядок: липка панель не вища за 96 px (D-741).
            <p className="text-ink-muted">
              <span className="lg:hidden">Оберіть послугу або діагностику.</span>
              <span className="hidden lg:inline">
                Оберіть послугу або «Не знаю, потрібна діагностика».
              </span>
            </p>
          )
        }
        error={error}
        onBack={onBack}
        primaryDisabled={query.isError}
        onPrimary={() => (selected.length ? onNext() : setError('Оберіть хоча б одну послугу.'))}
      />
    </>
  );
}
