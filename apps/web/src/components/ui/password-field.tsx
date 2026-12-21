'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useId, useState, type InputHTMLAttributes, type Ref } from 'react';
import { cn } from '@/lib/cn';
import { describedById, FieldLabel, FieldMessage } from './field-parts';
import { Icon } from './icon';

export type PasswordFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string;
  hint?: string;
  error?: string;
  ref?: Ref<HTMLInputElement>;
};

/**
 * Поле пароля з кнопкою «Показати пароль» 48×48 у самому полі (docs/spec.md M4).
 * Кнопка — перемикач (`aria-pressed`), підпис змінюється на «Сховати пароль»; фокус лишається на кнопці.
 */
export function PasswordField({ label, hint, error, id, className, ...props }: PasswordFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [visible, setVisible] = useState(false);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <FieldLabel htmlFor={inputId}>{label}</FieldLabel>
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedById(inputId, error, hint)}
          className={cn(
            'min-h-12 w-full min-w-0 rounded-md border-2 bg-surface pr-14 pl-4 text-base text-ink outline-none transition-colors',
            'placeholder:text-ink-muted focus:border-ink',
            error ? 'border-danger' : 'border-line-strong',
          )}
          {...props}
        />
        <button
          type="button"
          aria-controls={inputId}
          aria-pressed={visible}
          aria-label={visible ? 'Сховати пароль' : 'Показати пароль'}
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex size-12 items-center justify-center rounded-md text-ink-muted transition-colors hover:text-ink"
        >
          <Icon icon={visible ? EyeOff : Eye} />
        </button>
      </div>
      <FieldMessage id={inputId} error={error} hint={hint} />
    </div>
  );
}
