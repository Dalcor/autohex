import type { ReactNode } from 'react';
import { CircleCheck } from 'lucide-react';

/** Явне підтвердження результату дії. */
export function SuccessNote({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-md border border-success/40 bg-surface p-4"
    >
      <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />
      <div className="flex flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {children && <p className="text-ink-muted">{children}</p>}
      </div>
    </div>
  );
}
