'use client';

import { AlertCircle } from 'lucide-react';
import { Button } from './button';

type InlineErrorProps = {
  message?: string;
  onRetry?: () => void;
};

/** Помилка на місці даних: людською мовою, без кодів, не більша за контент, який замінює. */
export function InlineError({
  message = 'Не вдалося завантажити дані. Спробуйте ще раз.',
  onRetry,
}: InlineErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-md border border-danger/40 bg-surface p-4 sm:flex-row sm:items-center"
    >
      <p className="flex flex-1 items-start gap-2 text-base">
        <AlertCircle aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
        {message}
      </p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Спробувати ще раз
        </Button>
      )}
    </div>
  );
}
