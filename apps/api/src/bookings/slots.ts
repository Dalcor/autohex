import {
  addDays,
  BOOKING_HORIZON_DAYS,
  hhmmToMinutes,
  kyivDateKey,
  kyivIso,
  kyivLocalToUtc,
  kyivMinutes,
  MIN_LEAD_MINUTES,
  SLOT_MINUTES,
  weekdayOfDateKey,
  type BranchHours,
  type SlotDay,
} from '@autohex/contracts';

/**
 * Правила слотів (docs/spec.md, M3) — чисті функції без БД, щоб кожне правило перевірялося юніт-тестом.
 * Слот — 30 хв часу приїзду від `opensAt` до `closesAt − 30 хв`; місткість — `Branch.slotCapacity`;
 * найраніший — не раніше ніж через 2 год від «зараз» у Києві; найпізніша дата — сьогодні + 30 днів.
 */

/** Межі запису від «зараз»: найраніший момент і остання дата (включно). */
export function bookingWindow(now: Date): { today: string; earliest: Date; lastDate: string } {
  const today = kyivDateKey(now);
  return {
    today,
    earliest: new Date(now.getTime() + MIN_LEAD_MINUTES * 60_000),
    lastDate: addDays(today, BOOKING_HORIZON_DAYS),
  };
}

/** Робочі години дня або null — вихідний. */
function dayHours(hours: readonly BranchHours[], dateKey: string) {
  const h = hours.find((x) => x.weekday === weekdayOfDateKey(dateKey));
  if (!h?.opensAt || !h.closesAt) return null;
  return { opens: hhmmToMinutes(h.opensAt), closes: hhmmToMinutes(h.closesAt) };
}

/** Початки всіх слотів дня за графіком (порожньо — вихідний). */
export function slotStartsForDay(hours: readonly BranchHours[], dateKey: string): Date[] {
  const h = dayHours(hours, dateKey);
  if (!h) return [];
  const starts: Date[] = [];
  for (let m = h.opens; m + SLOT_MINUTES <= h.closes; m += SLOT_MINUTES) {
    starts.push(kyivLocalToUtc(dateKey, m));
  }
  return starts;
}

/** Чи момент — початок слоту за графіком філії (кратний 30 хв, у робочих годинах). */
export function isSlotStart(hours: readonly BranchHours[], at: Date): boolean {
  if (at.getUTCSeconds() !== 0 || at.getUTCMilliseconds() !== 0) return false;
  const dateKey = kyivDateKey(at);
  const h = dayHours(hours, dateKey);
  if (!h) return false;
  const m = kyivMinutes(at);
  return m >= h.opens && m + SLOT_MINUTES <= h.closes && (m - h.opens) % SLOT_MINUTES === 0;
}

/** Чи слот у вікні запису: не раніше ніж через 2 год і не пізніше останньої дати. */
export function isWithinWindow(at: Date, now: Date): boolean {
  const { earliest, lastDate } = bookingWindow(now);
  return at.getTime() >= earliest.getTime() && kyivDateKey(at) <= lastDate;
}

export type SlotDaysInput = {
  hours: readonly BranchHours[];
  /** Перша дата «YYYY-MM-DD» (у Києві). */
  from: string;
  days: number;
  now: Date;
  capacity: number;
  /** Скільки активних заявок на кожен час: ключ — `Date.getTime()` початку слоту. */
  taken: ReadonlyMap<number, number>;
};

/**
 * Дні з слотами для GET /branches/:slug/slots. Вихідні — `isWorkingDay=false` без слотів.
 * `available=false` — слот минув, до нього менше 2 год, дата за межами 30 днів або місць немає.
 */
export function buildSlotDays(input: SlotDaysInput): SlotDay[] {
  const { hours, from, days, now, capacity, taken } = input;
  const result: SlotDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const starts = slotStartsForDay(hours, date);
    result.push({
      date,
      isWorkingDay: starts.length > 0,
      slots: starts.map((at) => ({
        startsAt: kyivIso(at),
        available: isWithinWindow(at, now) && (taken.get(at.getTime()) ?? 0) < capacity,
      })),
    });
  }
  return result;
}

/** Найближчі вільні слоти після (не включно) моменту `after` — для тексту 409 і підсвітки. */
export function nearestFreeSlots(days: readonly SlotDay[], after: Date, count = 2): Date[] {
  const found: Date[] = [];
  for (const day of days) {
    for (const s of day.slots) {
      const at = new Date(s.startsAt);
      if (s.available && at.getTime() > after.getTime()) found.push(at);
      if (found.length >= count) return found;
    }
  }
  return found;
}
