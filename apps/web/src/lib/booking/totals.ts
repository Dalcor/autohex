import type { Service } from '@autohex/contracts';
import { formatDuration, formatUAH } from '@/lib/format';

type Priced = Pick<Service, 'priceUah' | 'priceType' | 'durationMin'>;

/** Сума робіт: «від», якщо хоч одна ціна мінімальна; 0 — «безкоштовно». */
export function formatTotal(items: readonly Pick<Service, 'priceUah' | 'priceType'>[]): string {
  const sum = items.reduce((acc, s) => acc + s.priceUah, 0);
  if (sum === 0) return 'безкоштовно';
  return formatUAH(sum, { from: items.some((s) => s.priceType === 'FROM') });
}

export function totalMinutes(items: readonly Pick<Service, 'durationMin'>[]): number {
  return items.reduce((acc, s) => acc + s.durationMin, 0);
}

/** Панель кроку «Послуги» (AC-M3-10): «Обрано 2: від 1 150 ₴, близько 1 год 15 хв». */
export function selectionSummary(items: readonly Priced[]): string | null {
  if (items.length === 0) return null;
  return `Обрано ${items.length}: ${formatTotal(items)}, близько ${formatDuration(totalMinutes(items))}`;
}

/** Швидкий запис на головній (AC-M0-08): «Робота від 1 150 ₴, близько 1 год 15 хв». */
export function quickSummary(items: readonly Priced[]): string | null {
  if (items.length === 0) return null;
  const total = formatTotal(items);
  const price = total === 'безкоштовно' ? 'Огляд безкоштовний' : `Робота ${total}`;
  return `${price}, близько ${formatDuration(totalMinutes(items))}`;
}
