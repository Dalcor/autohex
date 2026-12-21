'use client';

import { apiMessages } from '@autohex/contracts';
import { AlertCircle } from 'lucide-react';
import { Button } from './button';
import { Icon } from './icon';

type InlineErrorProps = {
  message?: string;
  onRetry?: () => void;
  /** Повтор уже йде: кнопка неактивна і каже «Завантажуємо…». */
  retrying?: boolean;
};

/** Помилка на місці даних: людською мовою, без кодів, не більша за контент, який замінює. */
export function InlineError({
  message = apiMessages.loadFailed,
  onRetry,
  retrying = false,
}: InlineErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-4 rounded-md border border-danger/40 bg-surface p-4 sm:flex-row sm:items-center"
    >
      <p className="flex flex-1 items-start gap-2 text-base">
        <Icon icon={AlertCircle} className="mt-0.5 text-danger" />
        {message}
      </p>
      {onRetry && (
        <Button
          variant="secondary"
          onClick={onRetry}
          loading={retrying}
          loadingText="Завантажуємо…"
        >
          Спробувати ще раз
        </Button>
      )}
    </div>
  );
}
