'use client';

import { useQuery } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { loadErrorMessage } from '@/lib/api';
import { branchDistrict, branchesQuery, formatPhone, phoneHref } from '@/lib/branches';
import { contactPhone } from '@/lib/site';

const listClass = 'grid gap-4 sm:grid-cols-3 lg:col-span-7 lg:col-start-6';

/** Телефони філій у підвалі зі статусом на зараз (GET /branches; той самий кеш, що й на сторінці). */
export function FooterBranches() {
  const query = useQuery(branchesQuery);

  if (query.isPending) {
    return (
      <ul aria-hidden className={listClass}>
        {[0, 1, 2].map((i) => (
          <li key={i} className="flex flex-col gap-1">
            <Skeleton tone="dark" className="h-6 w-24" />
            <Skeleton tone="dark" className="h-5 w-32" />
            <div className="flex min-h-12 items-center">
              <Skeleton tone="dark" className="h-6 w-36" />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  if (query.isError) {
    return (
      <div className={`on-light text-ink ${listClass}`}>
        <InlineError
          message={loadErrorMessage(
            query.error,
            'Не вдалося завантажити телефони філій. Спробуйте ще раз.',
          )}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }
  if (query.data.length === 0) {
    return (
      <p className={`flex flex-col gap-1 ${listClass}`}>
        <span>Філії скоро з’являться.</span>
        <a href={contactPhone.href} className="flex min-h-12 items-center gap-2 font-semibold">
          <Phone aria-hidden className="size-4" />
          {contactPhone.display}
        </a>
      </p>
    );
  }
  return (
    <ul className={listClass}>
      {query.data.map((b) => (
        <li key={b.slug} className="flex flex-col gap-1">
          <span className="font-semibold">{branchDistrict(b.name)}</span>
          <span className="text-sm text-paper/75">{b.todayLabel}</span>
          <a
            href={phoneHref(b.phone)}
            className="flex min-h-12 items-center gap-2 font-semibold whitespace-nowrap"
          >
            <Phone aria-hidden className="size-4" />
            {formatPhone(b.phone)}
          </a>
        </li>
      ))}
    </ul>
  );
}
