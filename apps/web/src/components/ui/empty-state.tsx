import type { ReactNode } from 'react';

/** Порожній стан: одне речення, що сталося, і одна дія. Без ілюстрацій. */
export function EmptyState({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 rounded-md border border-line bg-surface p-4 sm:flex-row sm:items-center">
      <p className="flex-1 text-base">{message}</p>
      {action}
    </div>
  );
}
