'use client';

import { useId, useState, type ChangeEvent, type Ref, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';
import { describedById, FieldLabel, FieldMessage } from './field-parts';

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  ref?: Ref<HTMLTextAreaElement>;
};

/**
 * Багаторядкове поле (коментар до запису, нотатка адміністратора). Якщо задано `maxLength`,
 * під полем видно лічильник «120 / 500», щоб клієнт не втрачав текст на обрізанні.
 */
export function Textarea({
  label,
  hint,
  error,
  optional,
  id,
  className,
  maxLength,
  rows = 4,
  onChange,
  value,
  defaultValue,
  ...props
}: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [uncontrolledLength, setLength] = useState(String(defaultValue ?? '').length);
  const length = value !== undefined ? String(value).length : uncontrolledLength;

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setLength(e.target.value.length);
    onChange?.(e);
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <FieldLabel htmlFor={fieldId} optional={optional}>
        {label}
      </FieldLabel>
      <textarea
        id={fieldId}
        rows={rows}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        onChange={handleChange}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedById(fieldId, error, hint)}
        className={cn(
          // Мінімальна висота — за `rows`: 4 рядки ≈ 128 px, 3 (коментар у майстрі на телефоні) ≈ 96 px.
          rows >= 4 ? 'min-h-32' : 'min-h-24',
          'w-full resize-y rounded-md border-2 bg-surface px-4 py-2 text-base text-ink outline-none transition-colors',
          'placeholder:text-ink-muted focus:border-ink',
          error ? 'border-danger' : 'border-line-strong',
        )}
        {...props}
      />
      <div className="flex items-start justify-between gap-4">
        <FieldMessage id={fieldId} error={error} hint={hint} />
        {maxLength !== undefined && (
          <p className="ml-auto shrink-0 text-sm text-ink-muted tabular" aria-live="polite">
            {length} / {maxLength}
          </p>
        )}
      </div>
    </div>
  );
}
