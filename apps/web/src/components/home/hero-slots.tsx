'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Phone } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/icon';
import { linkOnDarkClass } from '@/components/ui/link-styles';
import { Skeleton } from '@/components/ui/skeleton';
import { branchDistrict, branchesQuery, phoneHref } from '@/lib/branches';
import { bookingUrl } from '@/lib/site';
import { slotLabel } from '@/lib/slots';
import { useNearestSlots, type NearestSlotState } from '@/lib/use-nearest-slots';

const ROW = 'flex min-h-12 items-center gap-4 border-b border-paper/20';
// w-24: найдовший район («Оболонь») вміщується, а рядок помилки з «Оновити» — у 360 px.
const NAME = 'w-24 shrink-0 font-semibold';

function SkeletonRows({ count }: { count: number }) {
  return (
    <ul aria-hidden data-testid="hero-slots-skeleton" className="mt-2 border-t border-paper/20">
      {Array.from({ length: count }, (_, i) => (
        <li key={i} className={ROW}>
          <Skeleton tone="dark" className="h-5 w-24" />
          <Skeleton tone="dark" className="h-6 w-36" />
        </li>
      ))}
    </ul>
  );
}

/** Порядок табла: спершу найраніший час; філії без часу — внизу; поки щось вантажиться — порядок філій. */
function order(slugs: string[], states: Map<string, NearestSlotState>): string[] {
  const all = slugs.map((s) => states.get(s));
  if (all.some((s) => !s || s.status === 'pending')) return slugs;
  const key = (slug: string) => {
    const s = states.get(slug);
    return s?.status === 'ok' && s.slot ? new Date(s.slot.startsAt).getTime() : Infinity;
  };
  return [...slugs].sort((a, b) => key(a) - key(b));
}

/**
 * Табло «Найближчий вільний час» у герої (AC-M0-09): для кожної активної філії — перший вільний слот
 * з GET /branches/:slug/slots; клік веде в майстер з обраними філією і часом. Немає часу на 30 днів —
 * «немає вільного часу, подзвоніть» з телефоном філії. Збій списку філій тут не показується:
 * про нього вже каже рядок районів вище (D-208).
 */
export function HeroSlots() {
  const branches = useQuery(branchesQuery);
  const list = branches.data ?? [];
  const states = useNearestSlots(list);

  if (branches.isError || (branches.isSuccess && list.length === 0)) return null;

  return (
    <div data-testid="hero-slots" className="max-w-xl lg:mt-4">
      <h2 className="text-base font-semibold text-paper/75">Найближчий вільний час</h2>
      {branches.isPending ? (
        <SkeletonRows count={3} />
      ) : (
        <ul className="mt-2 border-t border-paper/20">
          {order(
            list.map((b) => b.slug),
            states,
          ).map((slug) => {
            const b = list.find((x) => x.slug === slug);
            const state = states.get(slug);
            if (!b || !state) return null;
            const name = branchDistrict(b.name);
            if (state.status === 'pending') {
              return (
                <li key={slug} aria-hidden className={ROW}>
                  <span className={NAME}>{name}</span>
                  <Skeleton tone="dark" className="h-6 w-36" />
                </li>
              );
            }
            if (state.status === 'error') {
              return (
                <li key={slug} className={ROW}>
                  <span className={NAME}>{name}</span>
                  <span
                    role="alert"
                    className="flex min-w-0 flex-1 items-center gap-2 text-paper/85"
                  >
                    <Icon icon={AlertCircle} size="sm" className="text-accent" />
                    Час не завантажився.
                  </span>
                  <button
                    type="button"
                    className={cn(linkOnDarkClass, 'shrink-0')}
                    disabled={state.retrying}
                    aria-busy={state.retrying || undefined}
                    onClick={state.retry}
                  >
                    {state.retrying ? 'Оновлюємо…' : 'Оновити'}
                  </button>
                </li>
              );
            }
            if (!state.slot) {
              return (
                <li key={slug} className={ROW}>
                  <span className={NAME}>{name}</span>
                  <a
                    href={phoneHref(b.phone)}
                    className="flex min-h-12 flex-1 items-center gap-2 text-paper/85 underline decoration-paper/40 underline-offset-4"
                  >
                    <Icon icon={Phone} size="sm" />
                    немає вільного часу, подзвоніть
                  </a>
                </li>
              );
            }
            return (
              <li key={slug}>
                <Link
                  href={bookingUrl({ branch: slug, slot: state.slot.startsAt })}
                  className={`group ${ROW}`}
                >
                  <span className={NAME}>{name}</span>
                  <span className="flex-1 text-lg font-semibold text-accent underline-offset-4 group-hover:underline">
                    {slotLabel(state.slot, state.today)}
                  </span>
                  <ArrowRight aria-hidden className="size-5 text-paper/60 group-hover:text-paper" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
