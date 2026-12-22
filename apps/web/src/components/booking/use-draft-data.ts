'use client';

import type { Branch, Service } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useServices } from '@/components/services/use-services';
import { loadErrorMessage } from '@/lib/api';
import { branchesQuery } from '@/lib/branches';
import { useBookingDraft } from '@/lib/booking/store';

/** Текст помилки, коли не вдалося завантажити дані для зведення (філію або послуги). */
export const DRAFT_LOAD_ERROR = 'Не вдалося завантажити дані запису. Спробуйте ще раз.';

/**
 * Стан даних для зведення: `pending` — філії або послуги ще вантажаться; `error` — запит не вдався
 * (є `retry`); `ok` — є філія і всі обрані послуги. Поки не `ok`, суми й тривалості не показуємо:
 * порожній список дав би «безкоштовно» і «близько 0 хв».
 */
export type DraftDataStatus =
  | { status: 'pending' }
  | { status: 'error'; message: string; retrying: boolean; retry: () => void }
  | { status: 'ok' };

/** Обрані філія і послуги як об’єкти з API (той самий кеш, що в кроках майстра). */
export function useDraftData(): {
  branch: Branch | undefined;
  services: Service[];
  catalog: Service[];
  /** Філія ще вантажиться / не завантажилась / готова. */
  branchState: DraftDataStatus;
  /** Каталог послуг ще вантажиться / не завантажився / готовий. */
  servicesState: DraftDataStatus;
} {
  const branchSlug = useBookingDraft((s) => s.branchSlug);
  const serviceSlugs = useBookingDraft((s) => s.serviceSlugs);
  const branches = useQuery(branchesQuery);
  const servicesQuery = useServices();
  const catalog = useMemo(
    () => servicesQuery.data?.categories.flatMap((c) => c.services) ?? [],
    [servicesQuery.data],
  );
  const services = useMemo(
    () => catalog.filter((s) => serviceSlugs.includes(s.slug)),
    [catalog, serviceSlugs],
  );
  return {
    branch: branches.data?.find((b) => b.slug === branchSlug),
    services,
    catalog,
    branchState: stateOf(branches),
    servicesState: stateOf(servicesQuery),
  };
}

/** Стан одного запиту для зведення (експортовано для юніт-тесту). */
export function stateOf(q: {
  data: unknown;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => unknown;
}): DraftDataStatus {
  // Дані вже є (невдалий лише фоновий перезапит) — показуємо їх, а не помилку замість зведення.
  if (q.data !== undefined) return { status: 'ok' };
  if (q.isError)
    return {
      status: 'error',
      message: loadErrorMessage(q.error, DRAFT_LOAD_ERROR),
      retrying: q.isFetching,
      retry: () => void q.refetch(),
    };
  if (q.isPending) return { status: 'pending' };
  return { status: 'ok' };
}

/**
 * Спільний стан філії й послуг для зведення («Перевірка», «Ваш запис»): помилка важливіша за
 * завантаження; повтор перезапитує лише те, що не вдалося.
 */
export function combinedState(a: DraftDataStatus, b: DraftDataStatus): DraftDataStatus {
  if (a.status === 'error' && b.status === 'error')
    return {
      status: 'error',
      message: a.message,
      retrying: a.retrying || b.retrying,
      retry: () => {
        a.retry();
        b.retry();
      },
    };
  if (a.status === 'error') return a;
  if (b.status === 'error') return b;
  if (a.status === 'pending' || b.status === 'pending') return { status: 'pending' };
  return { status: 'ok' };
}
