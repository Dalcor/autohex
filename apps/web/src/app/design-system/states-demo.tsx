'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { InlineError } from '@/components/ui/inline-error';
import { Skeleton } from '@/components/ui/skeleton';

/** Демо станів для вітрини: завантаження → помилка → повтор. */
export function StatesDemo() {
  const [loading, setLoading] = useState(false);
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Завантаження: скелетон рядків прайсу</h3>
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4 border-b border-line py-4">
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-5 w-16" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">Помилка на місці даних</h3>
        <InlineError onRetry={() => undefined} />
        <h3 className="mt-4 font-semibold">Кнопка під час відправки</h3>
        <div>
          <Button
            loading={loading}
            onClick={() => {
              setLoading(true);
              setTimeout(() => setLoading(false), 1500);
            }}
          >
            Підтвердити запис
          </Button>
        </div>
      </div>
    </div>
  );
}
