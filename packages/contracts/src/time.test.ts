import { describe, expect, it } from 'vitest';
import { hhmmToMinutes, kyivClock, WEEKDAY_NAMES, WEEKDAY_SHORT } from './time';

describe('час у Києві', () => {
  it('день і хвилини — у Europe/Kyiv, а не в UTC (зима UTC+2, літо UTC+3)', () => {
    // 2027-01-13 23:30 UTC — уже четвер 01:30 у Києві.
    expect(kyivClock(new Date('2027-01-13T23:30:00Z'))).toEqual({ weekday: 4, minutes: 90 });
    // 2027-07-04 23:30 UTC — понеділок 02:30.
    expect(kyivClock(new Date('2027-07-04T23:30:00Z'))).toEqual({ weekday: 1, minutes: 150 });
  });

  it('назви днів за ISO-номером і «ГГ:ХХ» у хвилини', () => {
    expect(WEEKDAY_SHORT[1]).toBe('пн');
    expect(WEEKDAY_NAMES[7]).toBe('Неділя');
    expect(hhmmToMinutes('19:30')).toBe(1170);
  });
});
