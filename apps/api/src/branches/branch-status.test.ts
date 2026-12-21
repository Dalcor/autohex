import type { BranchHours } from '@autohex/contracts';
import { describe, expect, it } from 'vitest';
import { branchSeeds } from '../seed/branches';
import { branchStatus, kyivClock } from './branch-status';

/** Графік сиду у форматі відповіді API. */
function hoursOf(slug: string): BranchHours[] {
  const seed = branchSeeds.find((b) => b.slug === slug);
  if (!seed) throw new Error(slug);
  return seed.week.map((d, i) => ({
    weekday: i + 1,
    opensAt: d?.[0] ?? null,
    closesAt: d?.[1] ?? null,
  }));
}

// 2027-01-13 — середа. Зимовий час Києва — UTC+2.
const at = (local: string) => new Date(`${local}+02:00`);

describe('branchStatus — статус філії за часом Києва', () => {
  it('AC-M2-02 середа 19:30, Оболонь (пн–сб до 19:00) → зачинено, відкриється завтра о 08:00', () => {
    expect(branchStatus(hoursOf('obolon'), at('2027-01-13T19:30:00'))).toEqual({
      isOpenNow: false,
      todayLabel: 'Зачинено, відкриється завтра о 08:00',
    });
  });

  it('у робочий час → «Відкрито до 19:00»', () => {
    expect(branchStatus(hoursOf('obolon'), at('2027-01-13T09:10:00'))).toEqual({
      isOpenNow: true,
      todayLabel: 'Відкрито до 19:00',
    });
  });

  it('сьогодні до відкриття → «Зачинено, відкриється о 09:00»', () => {
    expect(branchStatus(hoursOf('pozniaky'), at('2027-01-13T07:45:00'))).toEqual({
      isOpenNow: false,
      todayLabel: 'Зачинено, відкриється о 09:00',
    });
  });

  it('рівно о закритті вже зачинено, рівно о відкритті вже відкрито', () => {
    expect(branchStatus(hoursOf('obolon'), at('2027-01-13T19:00:00')).isOpenNow).toBe(false);
    expect(branchStatus(hoursOf('obolon'), at('2027-01-13T08:00:00')).isOpenNow).toBe(true);
  });

  it('через вихідний → «Зачинено, відкриється в пн о 08:00» (Оболонь, субота ввечері і неділя)', () => {
    const label = 'Зачинено, відкриється в пн о 08:00';
    expect(branchStatus(hoursOf('obolon'), at('2027-01-16T20:00:00')).todayLabel).toBe(label);
    expect(branchStatus(hoursOf('obolon'), at('2027-01-17T12:00:00')).todayLabel).toBe(
      'Зачинено, відкриється завтра о 08:00',
    );
    expect(branchStatus(hoursOf('teremky'), at('2027-01-16T15:30:00')).todayLabel).toBe(label);
  });

  it('субота в Теремках — скорочений день до 15:00', () => {
    expect(branchStatus(hoursOf('teremky'), at('2027-01-16T10:00:00')).todayLabel).toBe(
      'Відкрито до 15:00',
    );
  });

  it('«у вт» перед днем на «в»; без робочих днів — «Тимчасово зачинено»', () => {
    const onlyTuesday: BranchHours[] = [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
      weekday === 2
        ? { weekday, opensAt: '10:00', closesAt: '12:00' }
        : { weekday, opensAt: null, closesAt: null },
    );
    expect(branchStatus(onlyTuesday, at('2027-01-14T10:00:00')).todayLabel).toBe(
      'Зачинено, відкриється у вт о 10:00',
    );
    expect(branchStatus([], at('2027-01-14T10:00:00'))).toEqual({
      isOpenNow: false,
      todayLabel: 'Тимчасово зачинено',
    });
  });

  it('день і час беруться в Europe/Kyiv, а не в UTC (літній час UTC+3)', () => {
    // 2027-07-04 23:30 UTC = понеділок 02:30 у Києві.
    expect(kyivClock(new Date('2027-07-04T23:30:00Z'))).toEqual({ weekday: 1, minutes: 150 });
  });
});
