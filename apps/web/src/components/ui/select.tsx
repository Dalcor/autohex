'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Select as RadixSelect } from 'radix-ui';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { describedById, FieldLabel, FieldMessage } from './field-parts';

export type SelectOption = { value: string; label: string };

export type SelectProps = {
  label: string;
  options: readonly SelectOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** Текст, коли нічого не обрано: «Оберіть марку» (можна різний для ширин — ReactNode). */
  placeholder?: ReactNode;
  hint?: string;
  error?: string;
  optional?: boolean;
  name?: string;
  id?: string;
  disabled?: boolean;
  /**
   * Після закриття списку Radix повертає фокус на поле; `preventDefault()` тут дозволяє перевести його
   * деінде (напр. у поле «Яка марка» після «Інша»).
   */
  onCloseAutoFocus?: (event: Event) => void;
  required?: boolean;
  className?: string;
};

/**
 * Список вибору (Radix Select): підпис над полем, висота 48, рядки списку 48.
 * На телефоні список відкривається під полем; клавіатура — стрілки, Enter, Escape, пошук літерою.
 */
export function Select({
  label,
  options,
  placeholder = 'Оберіть',
  hint,
  error,
  optional,
  id,
  className,
  onCloseAutoFocus,
  ...props
}: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const labelId = `${fieldId}-label`;
  // Повна назва обраного — підказкою, лише коли значення справді обрізане «…» (вузьке поле) і лише в
  // контрольованому режимі (у неконтрольованому значення тут невідоме). `title` стоїть на тексті, а не на кнопці:
  // так він не стає доступним описом і скрінрідер не читає назву двічі.
  const current = props.value ? options.find((o) => o.value === props.value)?.label : undefined;
  const valueRef = useRef<HTMLSpanElement>(null);
  const [clipped, setClipped] = useState(false);
  useEffect(() => {
    const el = valueRef.current;
    if (!el || !current) return;
    const sync = () => setClipped(el.scrollWidth > el.clientWidth);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, [current]);

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <FieldLabel id={labelId} htmlFor={fieldId} optional={optional}>
        {label}
      </FieldLabel>
      <RadixSelect.Root {...props}>
        <RadixSelect.Trigger
          id={fieldId}
          aria-labelledby={labelId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedById(fieldId, error, hint)}
          className={cn(
            'flex min-h-12 w-full items-center justify-between gap-2 rounded-md border-2 bg-surface px-4 text-left text-base text-ink outline-none transition-colors',
            'focus-visible:border-ink data-[placeholder]:text-ink-muted data-[state=open]:border-ink',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error ? 'border-danger' : 'border-line-strong',
          )}
        >
          {/* Довга назва у вузькому полі (марка в пів рядка на 360 px) обрізається «…», а не ламає рядок. */}
          <span
            ref={valueRef}
            title={current && clipped ? current : undefined}
            className="min-w-0 truncate"
          >
            <RadixSelect.Value placeholder={placeholder} />
          </span>
          <RadixSelect.Icon>
            <ChevronDown aria-hidden className="size-5 shrink-0 text-ink-muted" />
          </RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal>
          <RadixSelect.Content
            position="popper"
            sideOffset={4}
            onCloseAutoFocus={onCloseAutoFocus}
            className="z-50 max-h-[min(var(--radix-select-content-available-height),20rem)] w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border-2 border-ink bg-surface"
          >
            <RadixSelect.Viewport className="p-1">
              {options.map((o) => (
                <RadixSelect.Item
                  key={o.value}
                  value={o.value}
                  className={cn(
                    'relative flex min-h-12 cursor-pointer items-center rounded-sm pr-12 pl-4 text-base outline-none select-none',
                    'data-[highlighted]:bg-paper data-[state=checked]:font-semibold',
                  )}
                >
                  <RadixSelect.ItemText>{o.label}</RadixSelect.ItemText>
                  <RadixSelect.ItemIndicator className="absolute right-4 inline-flex">
                    <Check aria-hidden className="size-5" />
                  </RadixSelect.ItemIndicator>
                </RadixSelect.Item>
              ))}
            </RadixSelect.Viewport>
          </RadixSelect.Content>
        </RadixSelect.Portal>
      </RadixSelect.Root>
      <FieldMessage id={fieldId} error={error} hint={hint} />
    </div>
  );
}
