import type { BranchHours } from '@autohex/contracts';
import { describe, expect, it } from 'vitest';
import {
  branchDistrict,
  formatPhone,
  formatWeekHours,
  kyivWeekday,
  phoneHref,
  statusLabel,
  weekSchedule,
} from './branches';

const week = (days: ([string, string] | null)[]): BranchHours[] =>
  days.map((d, i) => ({ weekday: i + 1, opensAt: d?.[0] ?? null, closesAt: d?.[1] ?? null }));

const obolon = week([...Array<[string, string]>(6).fill(['08:00', '19:00']), null]);
const pozniaky = week(Array<[string, string]>(7).fill(['09:00', '20:00']));
const teremky = week([
  ...Array<[string, string]>(5).fill(['08:00', '18:00']),
  ['09:00', '15:00'],
  null,
]);

describe('формат філій', () => {
  it('графік тижня одним рядком', () => {
    expect(formatWeekHours(obolon)).toBe('пн–сб 08:00–19:00, нд — вихідний');
    expect(formatWeekHours(pozniaky)).toBe('щодня 09:00–20:00');
    expect(formatWeekHours(teremky)).toBe('пн–пт 08:00–18:00, сб 09:00–15:00, нд — вихідний');
  });

  it('графік по днях: вихідний словом', () => {
    const rows = weekSchedule(obolon);
    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({ weekday: 1, day: 'Понеділок', hours: '08:00–19:00' });
    expect(rows[6]).toEqual({ weekday: 7, day: 'Неділя', hours: 'вихідний' });
  });

  it('AC-M2-03 телефон: tel:+380… і «044 334 12 90» для показу', () => {
    expect(phoneHref('+380443341290')).toBe('tel:+380443341290');
    expect(formatPhone('+380443341290')).toBe('044 334 12 90');
  });

  it('район з назви філії', () => {
    expect(branchDistrict('AutoHex Оболонь')).toBe('Оболонь');
    expect(branchDistrict('Позняки')).toBe('Позняки');
  });

  it('статус: час не відривається від «о»/«до»', () => {
    expect(statusLabel('Зачинено, відкриється завтра о 08:00')).toBe(
      'Зачинено, відкриється завтра о\u00a008:00',
    );
    expect(statusLabel('Відкрито до 19:00')).toBe('Відкрито до\u00a019:00');
  });

  it('день тижня — у Києві', () => {
    // 2027-01-13 23:30 UTC — уже четвер у Києві (UTC+2).
    expect(kyivWeekday(new Date('2027-01-13T23:30:00Z'))).toBe(4);
  });
});
