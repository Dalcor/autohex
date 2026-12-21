'use client';

import { ChevronDown } from 'lucide-react';
import { Collapsible } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

type DisclosureProps = {
  /** Текст кнопки-розкривачки: «Графік на тиждень». */
  label: string;
  children: ReactNode;
  defaultOpen?: boolean;
  className?: string;
};

/**
 * Розкривний блок (Radix Collapsible): кнопка-рядок ≥ 48 px з шевроном, що повертається.
 * Для другорядних подробиць, які не мають займати місце в списку (графік філії на тиждень).
 */
export function Disclosure({ label, children, defaultOpen, className }: DisclosureProps) {
  return (
    <Collapsible.Root defaultOpen={defaultOpen} className={cn('flex flex-col', className)}>
      <Collapsible.Trigger className="group flex min-h-12 items-center gap-2 self-start font-semibold underline-offset-4 hover:underline">
        {label}
        <Icon
          icon={ChevronDown}
          className="transition-transform duration-150 ease-out group-data-[state=open]:rotate-180 motion-reduce:transition-none"
        />
      </Collapsible.Trigger>
      <Collapsible.Content className="pb-2">{children}</Collapsible.Content>
    </Collapsible.Root>
  );
}
