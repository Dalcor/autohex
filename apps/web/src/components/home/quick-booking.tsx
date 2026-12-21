'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { formatUAH } from '@/lib/format';
import { bookingUrl, branches, popularServices } from '@/lib/site';

const INSPECTION = {
  slug: 'diagnostics-general',
  name: 'Не знаю, потрібен огляд',
  durationMin: 20,
};

function durationLabel(totalMin: number): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} хв`;
  return m === 0 ? `${h} год` : `${h} год ${m} хв`;
}

/** Підсумок вибору одним реченням: «Робота від 1 150 ₴, близько 1 год 15 хв». */
export function quickBookingSummary(selected: string[]): string | null {
  const items = popularServices.filter((s) => selected.includes(s.slug));
  const inspection = selected.includes(INSPECTION.slug);
  if (items.length === 0) {
    return inspection
      ? `Огляд безкоштовний, близько ${durationLabel(INSPECTION.durationMin)}`
      : null;
  }
  const price = items.reduce((sum, s) => sum + s.priceUah, 0);
  const minutes =
    items.reduce((sum, s) => sum + s.durationMin, 0) + (inspection ? INSPECTION.durationMin : 0);
  const from = items.some((s) => s.from) ? 'від ' : '';
  return `Робота ${from}${formatUAH(price)}, близько ${durationLabel(minutes)}`;
}

/**
 * Секція головної, що сама починає запис: філія + послуги → «Обрати час».
 * Переносить вибір у майстер запису (M3) через query-параметри.
 */
export function QuickBooking() {
  const [branch, setBranch] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (slug: string) =>
    setSelected((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));

  const summary = useMemo(() => quickBookingSummary(selected), [selected]);
  const href = bookingUrl({ branch: branch ?? undefined, services: selected });
  const options = [
    ...popularServices.map((s) => ({
      slug: s.slug,
      name: s.short,
      price: formatUAH(s.priceUah, { from: s.from }),
      wide: false,
    })),
    { slug: INSPECTION.slug, name: INSPECTION.name, price: 'безкоштовно', wide: true },
  ];

  return (
    <form
      aria-labelledby="quick-booking-title"
      className="flex flex-col gap-8"
      onSubmit={(e) => e.preventDefault()}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Філія</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {branches.map((b) => {
            const active = branch === b.slug;
            return (
              <label
                key={b.slug}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center gap-4 rounded-md border-2 bg-surface px-4 py-2 sm:items-start',
                  active ? 'border-ink' : 'border-line-strong hover:border-ink',
                )}
              >
                <input
                  type="radio"
                  name="branch"
                  value={b.slug}
                  checked={active}
                  onChange={() => setBranch(b.slug)}
                  className="size-5 shrink-0 accent-ink sm:mt-0.5"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{b.name}</span>
                  {/* Адреса на мобільному є в секції «Філії»; тут — лише з sm, в один рядок. */}
                  <span className="hidden text-sm text-ink-muted sm:block">{b.address}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Що зробити</legend>
        {/* Рядки, як у філій: прапорець, назва, ціна стовпцем праворуч. */}
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((s) => {
            const active = selected.includes(s.slug);
            return (
              <label
                key={s.slug}
                className={cn(
                  'flex min-h-12 cursor-pointer items-center gap-4 rounded-md border-2 px-4 py-2 leading-tight font-semibold',
                  'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                  s.wide && 'sm:col-span-2',
                  active
                    ? 'border-ink bg-ink text-paper'
                    : 'border-line-strong bg-surface hover:border-ink',
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={active}
                  onChange={() => toggle(s.slug)}
                />
                <span
                  aria-hidden
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-sm border-2',
                    active ? 'border-paper bg-paper text-ink' : 'border-line-strong',
                  )}
                >
                  {active && <Check className="size-4" strokeWidth={3} />}
                </span>
                <span className="flex-1">{s.name}</span>
                <span
                  className={cn(
                    'tabular shrink-0 text-sm font-medium',
                    active ? 'text-paper/80' : 'text-ink-muted',
                  )}
                >
                  {s.price}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base" aria-live="polite">
          {summary ? (
            <span className="font-semibold">{summary}</span>
          ) : (
            <span className="text-ink-muted">Ціну порахуємо, щойно оберете послугу.</span>
          )}
        </p>
        <Button asChild size="lg">
          <Link href={href}>Обрати час</Link>
        </Button>
      </div>
    </form>
  );
}
