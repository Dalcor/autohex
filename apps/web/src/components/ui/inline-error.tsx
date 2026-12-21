'use client';

import { apiMessages } from '@autohex/contracts';
import { AlertCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Button } from './button';
import { Icon } from './icon';

type InlineErrorProps = {
  message?: string;
  onRetry?: () => void;
  /** Повтор уже йде: кнопка неактивна і каже «Завантажуємо…». */
  retrying?: boolean;
  /** Повтор тимчасово недоступний (та сама дія вже йде з іншої кнопки). */
  retryDisabled?: boolean;
  /** Текст кнопки повтору, поки він іде. */
  retryingText?: string;
  /** Інші дії замість або поруч із повтором (напр. «Увійти іншим записом» і «На сайт»). */
  actions?: ReactNode;
};

/** Помилка на місці даних: людською мовою, без кодів, не більша за контент, який замінює. */
export function InlineError({
  message = apiMessages.loadFailed,
  onRetry,
  retrying = false,
  retryDisabled = false,
  retryingText = 'Завантажуємо…',
  actions,
}: InlineErrorProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col gap-4 rounded-md border border-danger/40 bg-surface p-4',
        // Кілька дій — під текстом, щоб текст не стискався в вузьку колонку.
        !actions && 'sm:flex-row sm:items-center',
      )}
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
          disabled={retryDisabled}
          loadingText={retryingText}
        >
          Спробувати ще раз
        </Button>
      )}
      {actions && <div className="flex flex-wrap items-center gap-4">{actions}</div>}
    </div>
  );
}
