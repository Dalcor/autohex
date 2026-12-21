'use client';

import {
  type AdminBooking,
  type AdminBookingList,
  type ChangeBookingStatusInput,
  type UpdateAdminBookingInput,
} from '@autohex/contracts';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { apiQuery, type BookingFilters } from '@/lib/admin-bookings';

/** Автооновлення списку (docs/spec.md, M5 «UI»): нова заявка з’являється без перезавантаження. */
export const BOOKINGS_REFETCH_MS = 30_000;

export const adminBookingsKey = ['admin', 'bookings'] as const;
export const adminBookingKey = (id: string) => ['admin', 'booking', id] as const;

/**
 * Список заявок за фільтрами. Кожні 30 с перезапитується (і у фоновій вкладці — адміністратор чекає
 * нові заявки, поки працює в іншій). Поки вантажиться інша сторінка чи фільтр — видно попередній список.
 */
export function useAdminBookings(filters: BookingFilters) {
  return useQuery({
    queryKey: [...adminBookingsKey, apiQuery(filters)],
    queryFn: () => apiFetch<AdminBookingList>(`/admin/bookings${apiQuery(filters)}`),
    refetchInterval: BOOKINGS_REFETCH_MS,
    refetchIntervalInBackground: true,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

export function useAdminBooking(id: string) {
  return useQuery({
    queryKey: adminBookingKey(id),
    queryFn: () => apiFetch<AdminBooking>(`/admin/bookings/${encodeURIComponent(id)}`),
    staleTime: 0,
  });
}

/** Нова версія заявки після зміни: картка — одразу з відповіді, список — перезапитати. */
function useApplyBooking(id: string) {
  const queryClient = useQueryClient();
  return (booking: AdminBooking) => {
    queryClient.setQueryData(adminBookingKey(id), booking);
    void queryClient.invalidateQueries({ queryKey: adminBookingsKey });
  };
}

export function useChangeStatus(id: string) {
  const apply = useApplyBooking(id);
  return useMutation({
    mutationFn: (body: ChangeBookingStatusInput) =>
      apiFetch<AdminBooking>(`/admin/bookings/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: apply,
  });
}

export function useUpdateBooking(id: string) {
  const apply = useApplyBooking(id);
  return useMutation({
    mutationFn: (body: UpdateAdminBookingInput) =>
      apiFetch<AdminBooking>(`/admin/bookings/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: apply,
  });
}
