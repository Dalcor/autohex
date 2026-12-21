'use client';

import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { loadErrorMessage } from '@/lib/api';
import { BRANCHES_EMPTY, BRANCHES_LOAD_ERROR, branchDistrict, branchesQuery } from '@/lib/branches';
import { contactPhone, mapPointUrl, pluralUk } from '@/lib/site';

const lineClass = 'flex flex-wrap items-center gap-x-2 text-base text-paper/85';

/**
 * Рядок над заголовком героя: «3 філії в Києві: Оболонь · Позняки · Теремки» (AC-M0-11).
 * Кількість і райони — з GET /branches; кожен район веде на точку філії на карті (до M7 — Google Maps, D-026).
 */
export function HeroBranches() {
  const query = useQuery(branchesQuery);

  if (query.isPending) {
    return (
      <div data-testid="hero-branches" aria-hidden className="flex min-h-12 items-center">
        <Skeleton tone="dark" className="h-5 w-full max-w-sm" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div data-testid="hero-branches" className="on-light text-ink">
        <InlineError
          message={loadErrorMessage(query.error, BRANCHES_LOAD_ERROR)}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }

  const branches = query.data;
  if (branches.length === 0) {
    return (
      <p data-testid="hero-branches" className={lineClass}>
        {BRANCHES_EMPTY}
        <a
          href={contactPhone.href}
          className="inline-flex min-h-12 items-center font-semibold text-paper underline decoration-paper/40 underline-offset-4 hover:decoration-paper"
        >
          Записатися телефоном: {contactPhone.display}
        </a>
      </p>
    );
  }

  return (
    <p data-testid="hero-branches" className={lineClass}>
      <span className="inline-flex basis-full items-center gap-2 sm:basis-auto">
        <MapPin aria-hidden className="size-4 shrink-0" />
        {branches.length} {pluralUk(branches.length, ['філія', 'філії', 'філій'])} в Києві:
      </span>
      {branches.map((b, i) => (
        <span key={b.slug} className="inline-flex items-center gap-2">
          {i > 0 && <span aria-hidden>·</span>}
          <a
            href={mapPointUrl(b.lat, b.lng)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${branchDistrict(b.name)}: ${b.address} на карті`}
            className="inline-flex min-h-12 items-center font-semibold text-paper underline decoration-paper/40 underline-offset-4 hover:decoration-paper"
          >
            {branchDistrict(b.name)}
          </a>
        </span>
      ))}
    </p>
  );
}
