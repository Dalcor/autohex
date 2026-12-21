'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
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

/**
 * Секція головної, що сама починає запис: філія + послуги → «Обрати час».
 * Переносить вибір у майстер запису (M3) через query-параметри.
 */
export function QuickBooking() {
  const [branch, setBranch] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const toggle = (slug: string) =>
    setSelected((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));

  const summary = useMemo(() => {
    const items = popularServices.filter((s) => selected.includes(s.slug));
    const inspection = selected.includes(INSPECTION.slug);
    if (items.length === 0) {
      return inspection ? `Огляд безкоштовний · ≈ ${durationLabel(INSPECTION.durationMin)}` : null;
    }
    const price = items.reduce((sum, s) => sum + s.priceUah, 0);
    const minutes =
      items.reduce((sum, s) => sum + s.durationMin, 0) + (inspection ? INSPECTION.durationMin : 0);
    const from = items.some((s) => s.from);
    return `Робота: ${formatUAH(price, { from })} · ≈ ${durationLabel(minutes)}`;
  }, [selected]);

  const href = bookingUrl({ branch: branch ?? undefined, services: selected });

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
                  'flex min-h-14 cursor-pointer items-center gap-2 rounded-md border-2 bg-surface px-4 py-2',
                  active ? 'border-ink' : 'border-line hover:border-line-strong',
                )}
              >
                <input
                  type="radio"
                  name="branch"
                  value={b.slug}
                  checked={active}
                  onChange={() => setBranch(b.slug)}
                  className="size-5 shrink-0 accent-ink"
                />
                <span className="flex flex-col">
                  <span className="font-semibold">{b.name}</span>
                  <span className="text-sm text-ink-muted">{b.address}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Що зробити</legend>
        <div className="flex flex-wrap gap-2">
          {[...popularServices.map((s) => ({ slug: s.slug, name: s.short })), INSPECTION].map(
            (s) => {
              const active = selected.includes(s.slug);
              return (
                <label
                  key={s.slug}
                  className={cn(
                    'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md border-2 px-4 font-medium',
                    'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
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
                  {active && <Check aria-hidden className="size-4" />}
                  {s.name}
                </label>
              );
            },
          )}
        </div>
      </fieldset>

      <div className="flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-base" aria-live="polite">
          {summary ? (
            <span className="font-semibold tabular">{summary}</span>
          ) : (
            <span className="text-ink-muted">Ціну порахуємо, щойно оберете послугу.</span>
          )}
        </p>
        <Button asChild size="lg">
          <Link href={href}>
            Обрати час
            <ArrowRight aria-hidden className="size-5" />
          </Link>
        </Button>
      </div>
    </form>
  );
}
