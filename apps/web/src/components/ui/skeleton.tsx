import { cn } from '@/lib/cn';

/** Блок-заглушка під структуру контенту. Розмір задає той, хто використовує. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-sm bg-line', className)} />;
}
