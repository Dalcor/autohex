'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

/**
 * Налаштування TanStack Query (docs/spec.md, M0): GET — 1 повтор, мутації — без повторів.
 * `networkMode: 'always'` (D-042): без мережі запит не ставиться на паузу (вічний скелетон чи «Надсилаємо…»),
 * а падає в apiFetch з помилкою NETWORK — клієнт бачить «Немає з’єднання з сервером…» і кнопку повтору.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        networkMode: 'always',
      },
      mutations: { retry: 0, networkMode: 'always' },
    },
  });
}

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
