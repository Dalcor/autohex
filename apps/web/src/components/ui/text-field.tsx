import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';
import { describedById, FieldLabel, FieldMessage } from './field-parts';

export type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Незмінний префікс у полі, напр. «+380». */
  prefix?: ReactNode;
  ref?: Ref<HTMLInputElement>;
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

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <FieldLabel htmlFor={inputId} optional={optional}>
        {label}
      </FieldLabel>
      {/* Рамка — на самому input, щоб уся зона 48 px фокусувала поле; префікс лежить поверх. */}
      <div className="relative">
        {prefix && (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-4 text-ink-muted">
            {prefix}
          </span>
        )}
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedById(inputId, error, hint)}
          className={cn(
            'min-h-12 w-full min-w-0 rounded-md border-2 bg-surface px-4 text-base text-ink outline-none transition-colors',
            'placeholder:text-ink-muted/70 focus:border-ink',
            error ? 'border-danger' : 'border-line-strong',
            prefix ? 'pl-16' : undefined,
          )}
          {...props}
        />
      </div>
      <FieldMessage id={inputId} error={error} hint={hint} />
    </div>
  );
}
