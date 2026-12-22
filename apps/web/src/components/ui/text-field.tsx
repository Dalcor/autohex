import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';
import { describedById, FieldLabel, FieldMessage, inputClass } from './field-parts';

export type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  /** Незмінний префікс у полі, напр. «+380». */
  prefix?: ReactNode;
  /** Кнопка-іконка 48×48 всередині поля праворуч (напр. «Очистити пошук»). */
  trailing?: ReactNode;
  ref?: Ref<HTMLInputElement>;
};

/** Поле з підписом над ним (не плаваючим), підказкою і помилкою під ним. */
export function TextField({
  label,
  hint,
  error,
  optional,
  prefix,
  trailing,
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
          className={inputClass(
            error,
            cn(prefix ? 'pl-16' : undefined, trailing ? 'pr-12' : undefined),
          )}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-0 flex items-center">{trailing}</div>}
      </div>
      <FieldMessage id={inputId} error={error} hint={hint} />
    </div>
  );
}
