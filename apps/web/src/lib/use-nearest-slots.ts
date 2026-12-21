'use client';

import type { Branch } from '@autohex/contracts';
import { useQueries } from '@tanstack/react-query';
import { bookingUrl } from './site';
import { bookButtonLabel, firstFreeSlot, slotsQuery, todayOf, type FreeSlot } from './slots';

export type NearestSlotState =
  | { status: 'pending' }
  | { status: 'error'; retrying: boolean; retry: () => void }
  | { status: 'ok'; slot: FreeSlot | null; today: string };

/**
 * Найближчий вільний слот кожної філії з GET /branches/:slug/slots (AC-M0-09). Кеш `['slots', slug]`
 * спільний з кроком «Дата і час», тож майстер відкривається без повторного запиту.
 */
export function useNearestSlots(
  branches: readonly Pick<Branch, 'slug'>[],
): Map<string, NearestSlotState> {
  const results = useQueries({ queries: branches.map((b) => slotsQuery(b.slug)) });
  const map = new Map<string, NearestSlotState>();
  branches.forEach((b, i) => {
    const q = results[i];
    if (!q || q.isPending) map.set(b.slug, { status: 'pending' });
    else if (q.isError)
      map.set(b.slug, {
        status: 'error',
        retrying: q.isFetching,
        retry: () => void q.refetch(),
      });
    else
      map.set(b.slug, { status: 'ok', slot: firstFreeSlot(q.data.days), today: todayOf(q.data) });
  });
  return map;
}

/**
 * Кнопка запису в рядку філії (D-043): з найближчим часом «Записатися на 12:30» / «…на завтра, 08:00»,
 * а поки час вантажиться, не вдався або його немає — «Записатися сюди».
 */
export function branchBookAction(
  slug: string,
  state: NearestSlotState | undefined,
): { href: string; label: string } {
  if (state?.status === 'ok' && state.slot) {
    return {
      href: bookingUrl({ branch: slug, slot: state.slot.startsAt }),
      label: bookButtonLabel(state.slot, state.today),
    };
  }
  return { href: bookingUrl({ branch: slug }), label: 'Записатися сюди' };
}
