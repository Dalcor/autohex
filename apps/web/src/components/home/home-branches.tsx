'use client';

import { useQuery } from '@tanstack/react-query';
import { Phone } from 'lucide-react';
import { BranchRow, BranchRowsSkeleton } from '@/components/branches/branch-row';
import { BranchesEmpty } from '@/components/branches/branches-list';
import { branchDistrict, branchesQuery } from '@/lib/branches';
import { contactPhone } from '@/lib/site';
import { branchBookAction, useNearestSlots } from '@/lib/use-nearest-slots';

/**
 * Секція «Філії» на головній: дані й статус на зараз — з GET /branches, кнопка — з найближчим вільним
 * часом філії (GET /branches/:slug/slots, D-043). Якщо список філій не завантажився, помилку з повтором
 * уже показує рядок районів у герої; тут — лише телефон, щоб на сторінці не було двох однакових помилок (D-208).
 */
export function HomeBranches() {
  const query = useQuery(branchesQuery);
  const states = useNearestSlots(query.data ?? []);

  let body;
  if (query.isPending) body = <BranchRowsSkeleton />;
  else if (query.isError)
    body = (
      <p data-testid="home-branches-fallback" className="border-t border-ink pt-4">
        Адреси філій зараз не завантажились.{' '}
        <a
          href={contactPhone.href}
          className="inline-flex min-h-12 items-center gap-2 font-semibold whitespace-nowrap underline underline-offset-4"
        >
          <Phone aria-hidden className="size-4" />
          Записатися телефоном: {contactPhone.display}
        </a>
      </p>
    );
  else if (query.data.length === 0) body = <BranchesEmpty />;
  else
    body = (
      <ul className="border-t border-ink">
        {query.data.map((b) => (
          <BranchRow
            key={b.slug}
            branch={b}
            title={branchDistrict(b.name)}
            book={branchBookAction(b.slug, states.get(b.slug))}
          />
        ))}
      </ul>
    );

  return (
    <div data-testid="home-branches" className="mt-6">
      {body}
    </div>
  );
}
