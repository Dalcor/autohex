'use client';

import type { ServicesResponse } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export const servicesQueryKey = ['services'] as const;

/** Каталог послуг (GET /api/services). Один кеш для /services і блоку популярних на головній. */
export function useServices() {
  return useQuery({
    queryKey: servicesQueryKey,
    queryFn: () => apiFetch<ServicesResponse>('/services'),
  });
}
