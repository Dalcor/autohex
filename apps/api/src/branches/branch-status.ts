import type { BranchHours } from '@autohex/contracts';

/** Часовий пояс бізнесу (D-021). */
export const BUSINESS_TZ = 'Europe/Kyiv';

const kyivParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TZ,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const ISO_WEEKDAY: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

/** Короткі назви днів для «відкриється в пн о 08:00»; індекс = ISO weekday. */
const WEEKDAY_SHORT = ['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'] as const;

/** Локальний день тижня (1 = пн … 7 = нд) і хвилини від півночі в Києві. */
export function kyivClock(now: Date): { weekday: number; minutes: number } {
  const parts = Object.fromEntries(kyivParts.formatToParts(now).map((p) => [p.type, p.value]));
  const weekday = ISO_WEEKDAY[parts.weekday ?? ''];
  if (!weekday) throw new Error(`Невідомий день тижня: ${parts.weekday}`);
  return { weekday, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** «у вт», але «в пн», «в ср»: перед «в» милозвучніше «у». */
function onWeekday(weekday: number): string {
  const name = WEEKDAY_SHORT[weekday] ?? '';
  return name.startsWith('в') ? `у ${name}` : `в ${name}`;
}

export type BranchStatus = { isOpenNow: boolean; todayLabel: string };

/**
 * Статус філії на зараз у Києві (docs/spec.md, M2): «Відкрито до 19:00», «Зачинено, відкриється о 08:00»,
 * «Зачинено, відкриється завтра о 08:00», «Зачинено, відкриється в пн о 08:00».
 * Робочий інтервал — [opensAt, closesAt): о 19:00 філія вже зачинена.
 */
export function branchStatus(hours: readonly BranchHours[], now: Date): BranchStatus {
  const { weekday, minutes } = kyivClock(now);
  const byDay = new Map(hours.map((h) => [h.weekday, h]));
  const workday = (d: number) => {
    const h = byDay.get(d);
    return h?.opensAt && h.closesAt ? { opensAt: h.opensAt, closesAt: h.closesAt } : null;
  };

  const today = workday(weekday);
  if (today) {
    if (minutes >= toMinutes(today.opensAt) && minutes < toMinutes(today.closesAt)) {
      return { isOpenNow: true, todayLabel: `Відкрито до ${today.closesAt}` };
    }
    if (minutes < toMinutes(today.opensAt)) {
      return { isOpenNow: false, todayLabel: `Зачинено, відкриється о ${today.opensAt}` };
    }
  }

  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = ((weekday - 1 + ahead) % 7) + 1;
    const next = workday(day);
    if (!next) continue;
    const when = ahead === 1 ? 'завтра' : onWeekday(day);
    return { isOpenNow: false, todayLabel: `Зачинено, відкриється ${when} о ${next.opensAt}` };
  }
  return { isOpenNow: false, todayLabel: 'Тимчасово зачинено' };
}
