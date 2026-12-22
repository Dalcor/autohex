import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Статичний блок. Не клікабельний і не має hover — щоб не виглядати як кнопка. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('rounded-md border border-line bg-surface p-4 sm:p-6', className)}
      {...props}
    />
  );
}
