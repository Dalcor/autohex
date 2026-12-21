import { cn } from '@/lib/cn';

/**
 * Блок-заглушка під структуру контенту. Розмір задає той, хто використовує.
 * `tone="dark"` — для темних секцій (герой, підвал), де `line` зливається з тлом.
 */
export function Skeleton({
  className,
  tone = 'light',
}: {
  className?: string;
  tone?: 'light' | 'dark';
}) {
  return (
    <div
      aria-hidden
      className={cn(
        'animate-pulse rounded-sm',
        tone === 'dark' ? 'bg-paper/20' : 'bg-line',
        className,
      )}
    />
  );
}
