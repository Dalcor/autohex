import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Тон бейджа статусу (docs/spec.md, M5): accent — «Нова», dark — «Підтверджена»,
 * info — «В роботі», success — «Виконана», muted — «Скасована».
 */
export type BadgeTone = 'accent' | 'dark' | 'info' | 'success' | 'muted';

const tones: Record<BadgeTone, string> = {
  accent: 'bg-accent text-ink',
  dark: 'bg-ink text-paper',
  info: 'bg-info text-surface',
  success: 'bg-success text-surface',
  muted: 'border border-line-strong bg-surface text-ink-muted',
};

/** Бейдж статусу: «пігулка» — єдиний повністю круглий елемент (docs/design.md, 2). Не клікабельний. */
export function Badge({
  tone = 'muted',
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        'inline-flex min-h-7 items-center rounded-full px-2 text-sm font-semibold whitespace-nowrap',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
