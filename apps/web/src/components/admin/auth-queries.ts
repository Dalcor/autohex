'use client';

import type { AuthResponse, Login } from '@autohex/contracts';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch, ApiRequestError } from '@/lib/api';

export const meQueryKey = ['auth', 'me'] as const;

/** 401/403 не повторюємо: відповідь не зміниться, а користувача треба одразу вести на вхід. */
const isAuthError = (e: unknown) =>
  e instanceof ApiRequestError && (e.status === 401 || e.status === 403);

/** Поточний користувач (GET /auth/me). 401 — не увійшов або сесія скінчилась. */
export function useMe() {
  return useQuery({
    queryKey: meQueryKey,
    queryFn: () => apiFetch<AuthResponse>('/auth/me'),
    retry: (count, error) => !isAuthError(error) && count < 1,
    staleTime: 60_000,
  });
}

export const isUnauthorized = (e: unknown) => e instanceof ApiRequestError && e.status === 401;

export function useLogin() {
  return useMutation({
    mutationFn: (body: Login) =>
      apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  });
}

export function useLogout() {
  return useMutation({
    mutationFn: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
  });
}
