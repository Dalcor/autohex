import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

const sizes = { sm: 'size-4', md: 'size-5', lg: 'size-6' } as const;

/**
 * Іконка з набору lucide-react (лінія 2 px). Без `label` — декоративна (`aria-hidden`);
 * з `label` — читається скрінрідером. Інших SVG, крім логотипа, у проєкті немає (docs/design.md, 6).
 * Нові компоненти беруть іконки через `Icon`; прямий імпорт lucide в коді дизайн-проби (шапка, головна)
 * лишився як є — переписувати прийняту пробу заради обгортки не варто.
 */
export function Icon({
  icon: Glyph,
  size = 'md',
  label,
  className,
}: {
  icon: LucideIcon;
  size?: keyof typeof sizes;
  label?: string;
  className?: string;
}) {
  return label ? (
    <Glyph role="img" aria-label={label} className={cn(sizes[size], 'shrink-0', className)} />
  ) : (
    <Glyph aria-hidden className={cn(sizes[size], 'shrink-0', className)} />
  );
}
