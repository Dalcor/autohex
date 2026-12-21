'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { loadErrorMessage } from '@/lib/api';
import { InlineError } from './inline-error';

type QueryViewProps<T> = {
  query: Pick<
    UseQueryResult<T>,
    'data' | 'error' | 'isPending' | 'isError' | 'refetch' | 'isFetching'
  >;
  /** Скелетон тих самих розмірів, що й контент (скіл ui-states). */
  skeleton: ReactNode;
  /** Що показати, коли даних немає: одне речення + одна дія (EmptyState). */
  empty?: ReactNode;
  isEmpty?: (data: T) => boolean;
  /**
   * Текст збою сервера з контекстом: «Не вдалося завантажити ціни. Спробуйте ще раз.»
   * За замовчуванням — текст AC-M0-03 «Не вдалося завантажити дані…». Мережа — завжди про інтернет.
   */
  errorMessage?: string;
  /** Додаткова дія поруч із повтором (напр. «або зателефонуйте …» у майстрі запису). */
  errorActions?: ReactNode;
  children: (data: T) => ReactNode;
};

/**
 * Чотири стани блоку з даними API: завантаження → скелетон, помилка → InlineError з повтором
 * на місці даних (AC-M0-03), порожньо → `empty`, успіх → `children(data)`.
 */
export function QueryView<T>({
  query,
  skeleton,
  empty,
  isEmpty,
  errorMessage,
  errorActions,
  children,
}: QueryViewProps<T>) {
  if (query.isPending) return <>{skeleton}</>;
  if (query.isError) {
    return (
      <InlineError
        message={loadErrorMessage(query.error, errorMessage)}
        retrying={query.isFetching}
        onRetry={() => void query.refetch()}
        actions={errorActions}
      />
    );
  }
  const data = query.data as T;
  if (empty && isEmpty?.(data)) return <>{empty}</>;
  return <>{children(data)}</>;
}
