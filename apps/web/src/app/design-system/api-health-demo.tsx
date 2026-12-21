'use client';

import type { HealthResponse } from '@autohex/contracts';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { QueryView } from '@/components/ui/query-view';
import { Skeleton } from '@/components/ui/skeleton';
import { apiFetch } from '@/lib/api';

function Row({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <li className="flex min-h-12 items-center justify-between gap-4 border-b border-line">
      <span className="font-semibold">{name}</span>
      {children}
    </li>
  );
}

/**
 * Живий блок з даними API (GET /api/health через rewrite): показує всі стани QueryView.
 * На ньому e2e перевіряє AC-M0-03 — 500 від API → інлайн-помилка з повтором.
 */
export function ApiHealthDemo() {
  const query = useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthResponse>('/health'),
  });

  return (
    <div data-testid="api-health" className="max-w-xl">
      <QueryView
        query={query}
        skeleton={
          <ul aria-hidden className="border-t border-line">
            {[0, 1].map((i) => (
              <li
                key={i}
                className="flex min-h-12 items-center justify-between border-b border-line"
              >
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-7 w-24 rounded-full" />
              </li>
            ))}
          </ul>
        }
      >
        {(data) => (
          <ul className="border-t border-line">
            <Row name="Сервер записів">
              <Badge tone="success">На зв’язку</Badge>
            </Row>
            <Row name="База даних">
              {data.db === 'up' ? (
                <Badge tone="success">Підключена</Badge>
              ) : (
                <Badge tone="muted">Недоступна</Badge>
              )}
            </Row>
          </ul>
        )}
      </QueryView>
    </div>
  );
}
