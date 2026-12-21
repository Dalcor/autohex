import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { AlertCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Незмінний префікс у полі, напр. «+380». */
  prefix?: ReactNode;
};

/** Поле з підписом над ним (не плаваючим), підказкою і помилкою під ним. */
export function TextField({
  label,
  hint,
  error,
  optional,
  prefix,
  id,
  className,
  ...props
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy = error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label htmlFor={inputId} className="text-base font-semibold">
        {label}
        {optional && <span className="font-normal text-ink-muted"> (необов&apos;язково)</span>}
      </label>
      <div
        className={cn(
          'flex min-h-12 items-center rounded-md border-2 bg-surface transition-colors',
          'focus-within:border-ink',
          error ? 'border-danger' : 'border-line-strong',
        )}
      >
        {prefix && <span className="pl-4 text-ink-muted tabular">{prefix}</span>}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-11 w-full min-w-0 rounded-md bg-transparent px-4 text-base text-ink outline-none',
            'placeholder:text-ink-muted/70',
            prefix ? 'pl-2' : undefined,
          )}
          {...props}
        />
      </div>
      {error ? (
        <p
          id={`${inputId}-error`}
          className="flex items-start gap-1 text-sm font-medium text-danger"
        >
          <AlertCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
