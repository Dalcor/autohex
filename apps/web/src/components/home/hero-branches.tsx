'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertCircle, MapPin } from 'lucide-react';
import { Icon } from '@/components/ui/icon';
import { linkOnDarkClass } from '@/components/ui/link-styles';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiRequestError } from '@/lib/api';
import { BRANCHES_EMPTY, HERO_BRANCHES_ERROR, branchDistrict, branchesQuery } from '@/lib/branches';
import { apiMessages } from '@autohex/contracts';
import { contactPhone, mapPointUrl, pluralUk } from '@/lib/site';

const lineClass = 'flex flex-wrap items-center gap-x-2 text-base text-paper/85';

/**
 * Рядок над заголовком героя: «3 філії в Києві: Оболонь · Позняки · Теремки» (AC-M0-11).
 * Кількість і райони — з GET /branches; кожен район веде на точку філії на карті (до M7 — Google Maps, D-026).
 * Усі стани — на висоті самого рядка: герой лишається про ціну й вільний час, а не про збій (D-208).
 */
export function HeroBranches() {
  const query = useQuery(branchesQuery);

  if (query.isPending) {
    // На мобільному рядок — два рядки (підпис і райони), з sm — один.
    return (
      <div
        data-testid="hero-branches"
        aria-hidden
        className="flex flex-col sm:min-h-12 sm:justify-center"
      >
        <div className="flex min-h-6 items-center sm:hidden">
          <Skeleton tone="dark" className="h-5 w-40" />
        </div>
        <div className="flex min-h-12 items-center">
          <Skeleton tone="dark" className="h-6 w-64 max-w-full sm:w-96" />
        </div>
      </div>
    );
  }
  if (query.isError) {
    const offline = query.error instanceof ApiRequestError && query.error.code === 'NETWORK';
    return (
      <p data-testid="hero-branches" role="alert" className={lineClass}>
        <span className="inline-flex items-center gap-2">
          <Icon icon={AlertCircle} size="sm" className="text-accent" />
          {offline ? apiMessages.network : HERO_BRANCHES_ERROR}
        </span>
        {/* Текстова дія без рамки й відступів: рядок лишається рядком (D-208). */}
        <button
          type="button"
          className={linkOnDarkClass}
          disabled={query.isFetching}
          aria-busy={query.isFetching || undefined}
          onClick={() => void query.refetch()}
        >
          {query.isFetching ? 'Оновлюємо…' : 'Оновити'}
        </button>
      </p>
    );
  }

  const branches = query.data;
  if (branches.length === 0) {
    return (
      <p data-testid="hero-branches" className={lineClass}>
        {BRANCHES_EMPTY}
        <a href={contactPhone.href} className={linkOnDarkClass}>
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
            className={linkOnDarkClass}
          >
            {branchDistrict(b.name)}
          </a>
        </span>
      ))}
    </p>
  );
}
