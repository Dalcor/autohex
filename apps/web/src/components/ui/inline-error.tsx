'use client';

import { apiMessages } from '@autohex/contracts';
import { AlertCircle } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

type InlineErrorProps = {
  message?: string;
  onRetry?: () => void;
  /** Повтор уже йде: кнопка неактивна і каже «Завантажуємо…». */
  retrying?: boolean;
  /** `dark` — для темних секцій (герой, підвал): без білої плашки, контурна кнопка світла. */
  tone?: 'light' | 'dark';
};

/** Помилка на місці даних: людською мовою, без кодів, не більша за контент, який замінює. */
export function InlineError({
  message = apiMessages.loadFailed,
  onRetry,
  retrying = false,
  tone = 'light',
}: InlineErrorProps) {
  const dark = tone === 'dark';
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-4 rounded-md border p-4 sm:flex-row sm:items-center',
        dark ? 'border-paper/40 text-paper' : 'border-danger/40 bg-surface',
      )}
    >
      <p className="flex flex-1 items-start gap-2 text-base">
        <Icon icon={AlertCircle} className={cn('mt-0.5', dark ? 'text-accent' : 'text-danger')} />
        {message}
      </p>
      {onRetry && (
        <Button
          variant={dark ? 'secondary-on-dark' : 'secondary'}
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
