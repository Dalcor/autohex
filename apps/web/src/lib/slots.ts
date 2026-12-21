import {
  daysBetween,
  formatDateKey,
  formatKyivTime,
  kyivDateKey,
  MAX_SLOT_DAYS,
  MONTHS_GENITIVE,
  WEEKDAY_SHORT,
  weekdayOfDateKey,
  type SlotDay,
  type SlotsResponse,
} from '@autohex/contracts';
import { apiFetch } from './api';

/**
 * Вільний час філії (GET /branches/:slug/slots). Один запит на 31 день (сьогодні + 30, D-300):
 * той самий кеш бере табло героя, рядки філій і крок «Дата і час» майстра.
 * `from` не передаємо — API рахує «сьогодні» за своїм годинником (Europe/Kyiv).
 */
export const slotsQueryKey = (slug: string) => ['slots', slug] as const;

export function slotsQuery(slug: string) {
  return {
    queryKey: slotsQueryKey(slug),
    queryFn: () => apiFetch<SlotsResponse>(`/branches/${slug}/slots?days=${MAX_SLOT_DAYS}`),
  };
}

export const SLOTS_LOAD_ERROR = 'Не вдалося завантажити вільний час. Спробуйте ще раз.';

export type FreeSlot = { startsAt: string; date: string };

/** Перший вільний слот у відповіді або null — на 30 днів місць немає. */
export function firstFreeSlot(days: readonly SlotDay[]): FreeSlot | null {
  for (const day of days) {
    const slot = day.slots.find((s) => s.available);
    if (slot) return { startsAt: slot.startsAt, date: day.date };
  }
  return null;
}

/** «сьогодні», «завтра» або «пт, 15 січня» відносно першого дня відповіді (це «сьогодні» API). */
export function dayLabel(date: string, today: string): string {
  const diff = daysBetween(today, date);
  if (diff === 0) return 'сьогодні';
  if (diff === 1) return 'завтра';
  return formatDateKey(date);
}

/** «сьогодні, 11:30», «завтра, 08:00», «пт, 15 січня, 10:00» — рядок табла в герої. */
export function slotLabel(slot: FreeSlot, today: string): string {
  return `${dayLabel(slot.date, today)}, ${formatKyivTime(new Date(slot.startsAt))}`;
}

/**
 * Текст кнопки запису в рядку філії: час без дня, лише коли це сьогодні — так кнопка
 * не суперечить статусу «Зачинено, відкриється завтра о 08:00» (D-043).
 * «Записатися на 11:30», «Записатися на завтра, 08:00», «Записатися на пт, 10:00», «Записатися на 22 січня, 10:00».
 */
export function bookButtonLabel(slot: FreeSlot, today: string): string {
  const time = formatKyivTime(new Date(slot.startsAt));
  const diff = daysBetween(today, slot.date);
  if (diff === 0) return `Записатися на ${time}`;
  if (diff === 1) return `Записатися на завтра, ${time}`;
  if (diff < 7) return `Записатися на ${WEEKDAY_SHORT[weekdayOfDateKey(slot.date)]}, ${time}`;
  const day = Number(slot.date.slice(8, 10));
  const month = MONTHS_GENITIVE[Number(slot.date.slice(5, 7)) - 1];
  return `Записатися на ${day} ${month}, ${time}`;
}

/** «Сьогодні» за відповіддю API: перший день; запасний варіант — годинник пристрою. */
export function todayOf(data: SlotsResponse | undefined): string {
  return data?.days[0]?.date ?? kyivDateKey(new Date());
}

/** Найближча (після `date`) дата з вільними слотами. */
export function nextDateWithSlots(days: readonly SlotDay[], date: string): string | null {
  const next = days.find((d) => d.date > date && d.slots.some((s) => s.available));
  return next?.date ?? null;
}

/** Найближчі `count` вільних слотів після моменту `after` (підсвітка після 409, AC-M3-06). */
export function nearestFree(days: readonly SlotDay[], after: string, count = 2): string[] {
  const t = new Date(after).getTime();
  const out: string[] = [];
  for (const d of days) {
    for (const s of d.slots) {
      if (s.available && new Date(s.startsAt).getTime() > t) out.push(s.startsAt);
      if (out.length >= count) return out;
    }
  }
  return out;
}

/** Чи вільний конкретний момент (рівність за часом, а не рядком ISO). */
export function isSlotFree(days: readonly SlotDay[], startsAt: string): boolean {
  const t = new Date(startsAt).getTime();
  if (Number.isNaN(t)) return false;
  return days.some((d) => d.slots.some((s) => s.available && new Date(s.startsAt).getTime() === t));
}
