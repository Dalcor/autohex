import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/lib/cn';

type LinkCardProps = {
  href: string;
  title: ReactNode;
  meta?: ReactNode;
  aside?: ReactNode;
  className?: string;
};

/**
 * Рядок-посилання. Клікабельний цілком, тому має явну стрілку і підкреслення заголовка на hover —
 * так блок читається як посилання, а не як кнопка.
 */
export function LinkCard({ href, title, meta, aside, className }: LinkCardProps) {
  return (
    <Link
      href={href}
      className={cn(
        'group flex min-h-16 items-start gap-4 border-b border-line py-4',
        'transition-colors hover:border-line-strong',
        className,
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="font-semibold underline-offset-4 group-hover:underline">{title}</span>
        {meta && <span className="text-sm text-ink-muted">{meta}</span>}
      </span>
      {aside && <span className="shrink-0 text-right font-semibold tabular">{aside}</span>}
      <ArrowRight
        aria-hidden
        className="mt-0.5 size-5 shrink-0 text-ink-muted group-hover:text-ink"
      />
    </Link>
  );
}
