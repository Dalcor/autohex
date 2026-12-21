import { hhmmToMinutes, kyivClock, WEEKDAY_SHORT, type BranchHours } from '@autohex/contracts';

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
    if (minutes >= hhmmToMinutes(today.opensAt) && minutes < hhmmToMinutes(today.closesAt)) {
      return { isOpenNow: true, todayLabel: `Відкрито до ${today.closesAt}` };
    }
    if (minutes < hhmmToMinutes(today.opensAt)) {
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
