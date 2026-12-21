'use client';

import { useQuery } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';
import { loadErrorMessage } from '@/lib/api';
import {
  BRANCHES_EMPTY,
  FOOTER_BRANCHES_ERROR,
  branchDistrict,
  branchesQuery,
  formatPhone,
  phoneHref,
  statusLabel,
} from '@/lib/branches';
import { cn } from '@/lib/cn';
import { contactPhone } from '@/lib/site';

/** Місце блоку в сітці підвалу; внутрішня сітка в 3 колонки — лише для списку філій. */
const areaClass = 'lg:col-span-7 lg:col-start-6';
const listClass = cn('grid gap-4 sm:grid-cols-3', areaClass);

export type FooterBranchesFallback = 'inline' | 'phone';

/** Загальний телефон: запасний шлях записатися, коли телефонів філій немає. */
function CentralPhone({ text }: { text?: string }) {
  return (
    <div className={cn('flex flex-col gap-1', areaClass)}>
      {text && <p>{text}</p>}
      <a
        href={contactPhone.href}
        className="flex min-h-12 items-center gap-2 self-start font-semibold whitespace-nowrap"
      >
        <Phone aria-hidden className="size-4" />
        Записатися телефоном: {contactPhone.display}
      </a>
    </div>
  );
}

/**
 * Телефони філій у підвалі зі статусом на зараз (GET /branches; той самий кеш, що й на сторінці).
 * `errorFallback="phone"` — на сторінках, де той самий запит уже показує помилку з повтором (головна, /branches):
 * підвал не дублює її, а лишає загальний телефон (D-208).
 */
export function FooterBranches({
  errorFallback = 'inline',
}: {
  errorFallback?: FooterBranchesFallback;
}) {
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
    if (errorFallback === 'phone') return <CentralPhone />;
    return (
      <div data-testid="footer-branches-error" className={areaClass}>
        <InlineError
          tone="dark"
          message={loadErrorMessage(query.error, FOOTER_BRANCHES_ERROR)}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      </div>
    );
  }
  if (query.data.length === 0) return <CentralPhone text={BRANCHES_EMPTY} />;
  return (
    <ul className={listClass}>
      {query.data.map((b) => (
        <li key={b.slug} className="flex flex-col gap-1">
          <span className="font-semibold">{branchDistrict(b.name)}</span>
          <span className="text-sm text-paper/75">{statusLabel(b.todayLabel)}</span>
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
