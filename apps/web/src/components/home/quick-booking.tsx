'use client';

import type { Service } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { pickPopular } from '@/components/home/popular-services';
import { useServices } from '@/components/services/use-services';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { INSPECTION_SLUG } from '@/lib/booking/entry';
import { quickSummary } from '@/lib/booking/totals';
import { branchDistrict, branchesQuery } from '@/lib/branches';
import { cn } from '@/lib/cn';
import { formatServicePrice } from '@/lib/format';
import { bookingUrl } from '@/lib/site';

/**
 * Короткі назви для кнопок вибору: у секції мало місця, а повна назва є в прайсі нижче.
 * Невідома послуга (власник додав нову популярну) показується повною назвою.
 */
const SHORT_NAMES: Record<string, string> = {
  'oil-change': 'Заміна оливи',
  'brake-pads-front': 'Гальмівні колодки',
  'wheel-alignment-3d': 'Розвал-сходження',
  'engine-diagnostics': 'Діагностика двигуна',
  'ac-refill': 'Кондиціонер',
  'tire-fitting-r17-r19': 'Шиномонтаж R17–R19',
};
const INSPECTION_LABEL = 'Не знаю, потрібен огляд';

const QUIET = 'flex min-h-12 items-center text-ink-muted';

function OptionsSkeleton({ count, columns }: { count: number; columns: string }) {
  return (
    <div aria-hidden className={cn('grid gap-2', columns)}>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-12 rounded-md sm:h-16" />
      ))}
    </div>
  );
}

/**
 * Секція головної, що сама починає запис (D-023): філія + послуги → «Обрати час».
 * Філії й послуги — з API (GET /branches, GET /services; той самий кеш, що в героя й прайсу).
 * Якщо дані не завантажились, помилку показує свій блок сторінки (рядок районів, прайс, D-208);
 * тут — тихий рядок: вибрати можна і в майстрі.
 */
export function QuickBooking() {
  const branchesQ = useQuery(branchesQuery);
  const servicesQ = useServices();
  const [branch, setBranch] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const options = useMemo(() => {
    if (!servicesQ.data) return [];
    const all = servicesQ.data.categories.flatMap((c) => c.services);
    const popular = pickPopular(servicesQ.data).filter((s) => s.slug !== INSPECTION_SLUG);
    const inspection = all.find((s) => s.slug === INSPECTION_SLUG);
    return [
      ...popular.map((s) => ({ service: s, label: SHORT_NAMES[s.slug] ?? s.name, wide: false })),
      ...(inspection ? [{ service: inspection, label: INSPECTION_LABEL, wide: true }] : []),
    ];
  }, [servicesQ.data]);

  const toggle = (slug: string) =>
    setSelected((prev) => (prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug]));

  const chosen: Service[] = options.map((o) => o.service).filter((s) => selected.includes(s.slug));
  const summary = quickSummary(chosen);
  const branchKnown = branchesQ.data?.some((b) => b.slug === branch) ?? false;
  const href = bookingUrl({
    branch: branchKnown ? (branch ?? undefined) : undefined,
    services: selected,
  });

  return (
    <form
      aria-labelledby="quick-booking-title"
      className="flex flex-col gap-8"
      onSubmit={(e) => e.preventDefault()}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Філія</legend>
        {branchesQ.isPending ? (
          <OptionsSkeleton count={3} columns="sm:grid-cols-3" />
        ) : branchesQ.isError || branchesQ.data.length === 0 ? (
          <p className={QUIET}>Філію оберете на наступному кроці.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            {branchesQ.data.map((b) => {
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
                    <span className="font-semibold">{branchDistrict(b.name)}</span>
                    {/* Адреса на мобільному є в секції «Філії»; тут — лише з sm, в один рядок. */}
                    <span className="hidden text-sm text-ink-muted sm:block">{b.address}</span>
                  </span>
                </label>
              );
            })}
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-lg font-semibold">Що зробити</legend>
        {servicesQ.isPending ? (
          <OptionsSkeleton count={7} columns="sm:grid-cols-2" />
        ) : servicesQ.isError || options.length === 0 ? (
          <p className={QUIET}>Послуги оберете на наступному кроці.</p>
        ) : (
          /* Рядки, як у філій: прапорець, назва, ціна стовпцем праворуч. */
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map(({ service: s, label, wide }) => {
              const active = selected.includes(s.slug);
              return (
                <label
                  key={s.slug}
                  className={cn(
                    'flex min-h-12 cursor-pointer items-center gap-4 rounded-md border-2 px-4 py-2 leading-tight font-semibold',
                    'has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                    wide && 'sm:col-span-2',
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
                  <span className="flex-1">{label}</span>
                  <span
                    className={cn(
                      'shrink-0 text-sm font-medium',
                      active ? 'text-paper/80' : 'text-ink-muted',
                    )}
                  >
                    {formatServicePrice(s)}
                  </span>
                </label>
              );
            })}
          </div>
        )}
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
