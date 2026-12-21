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

describe('дати Києва для слотів', () => {
  it('ключ дати, зсув днів, день тижня', async () => {
    const t = await import('./time');
    expect(t.kyivDateKey(new Date('2027-01-13T23:30:00Z'))).toBe('2027-01-14');
    expect(t.addDays('2027-01-31', 1)).toBe('2027-02-01');
    expect(t.addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(t.daysBetween('2027-01-13', '2027-02-12')).toBe(30);
    expect(t.weekdayOfDateKey('2027-01-13')).toBe(3);
    expect(t.weekdayOfDateKey('2027-01-17')).toBe(7);
    expect(t.isValidDateKey('2027-02-29')).toBe(false);
    expect(t.isValidDateKey('2028-02-29')).toBe(true);
  });

  it('київський час → UTC взимку (+2), влітку (+3) і в день переходу', async () => {
    const t = await import('./time');
    expect(t.kyivLocalToUtc('2027-01-14', 600).toISOString()).toBe('2027-01-14T08:00:00.000Z');
    expect(t.kyivLocalToUtc('2027-07-14', 600).toISOString()).toBe('2027-07-14T07:00:00.000Z');
    // 28 березня 2027 — перехід на літній час о 03:00; 10:00 уже за UTC+3.
    expect(t.kyivLocalToUtc('2027-03-28', 600).toISOString()).toBe('2027-03-28T07:00:00.000Z');
    expect(t.kyivMinutes(new Date('2027-01-13T07:10:00Z'))).toBe(550);
  });

  it('формат «чт, 14 січня, 10:00»', async () => {
    const t = await import('./time');
    expect(t.formatKyivDateTime(new Date('2027-01-14T08:00:00Z'))).toBe('чт, 14 січня, 10:00');
    expect(t.formatDateKey('2027-01-15')).toBe('пт, 15 січня');
  });
});

describe('kyivIso', () => {
  it('слот у київському поясі, що читається в URL', async () => {
    const t = await import('./time');
    expect(t.kyivIso(new Date('2027-01-14T08:00:00Z'))).toBe('2027-01-14T10:00:00+02:00');
    expect(t.kyivIso(new Date('2027-07-14T07:30:00Z'))).toBe('2027-07-14T10:30:00+03:00');
  });
});
