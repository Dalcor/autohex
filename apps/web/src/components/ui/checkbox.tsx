'use client';

import { useId, type ReactNode, type Ref } from 'react';
import { Checkbox as RadixCheckbox } from 'radix-ui';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { describedById, FieldMessage } from './field-parts';

export type CheckboxProps = {
  /** Текст поруч із прапорцем. Посилання сюди не клади — для нього є `after`. */
  label: ReactNode;
  /**
   * Вміст під підписом, вирівняний з його текстом: напр. посилання «Політика конфіденційності»
   * (окремим рядком 48 px — посилання всередині <label> перемикало б прапорець).
   */
  after?: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  error?: string;
  hint?: string;
  name?: string;
  value?: string;
  id?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * Прапорець (Radix Checkbox). Зона натискання — увесь рядок з підписом, не менше 48 px (docs/design.md, 4).
 */
export function Checkbox({
  label,
  after,
  error,
  hint,
  id,
  className,
  onCheckedChange,
  ref,
  ...props
}: CheckboxProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label
        htmlFor={fieldId}
        className="flex min-h-12 cursor-pointer items-start gap-4 py-2 text-base has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
      >
        <RadixCheckbox.Root
          ref={ref}
          id={fieldId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedById(fieldId, error, hint)}
          onCheckedChange={(v) => onCheckedChange?.(v === true)}
          className={cn(
            'flex size-6 shrink-0 items-center justify-center rounded-sm border-2 bg-surface transition-colors',
            'data-[state=checked]:border-ink data-[state=checked]:bg-ink data-[state=checked]:text-paper',
            error ? 'border-danger' : 'border-line-strong',
          )}
          {...props}
        >
          <RadixCheckbox.Indicator>
            <Check aria-hidden className="size-4" strokeWidth={3} />
          </RadixCheckbox.Indicator>
        </RadixCheckbox.Root>
        <span className="pt-px">{label}</span>
      </label>
      {/* 24 px прапорця + 16 px gap = 40 px: текст під підписом починається там само. */}
      {after && <div className="pl-10">{after}</div>}
      {(error || hint) && (
        <div className="pl-10">
          <FieldMessage id={fieldId} error={error} hint={hint} />
        </div>
      )}
    </div>
  );
}
