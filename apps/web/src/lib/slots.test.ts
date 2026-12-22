import { nearestFreeSlots, type SlotDay } from '@autohex/contracts';
import { describe, expect, it } from 'vitest';
import {
  bookButtonLabel,
  dayLabel,
  firstFreeSlot,
  isSlotFree,
  nextDateWithSlots,
  slotLabel,
} from './slots';

const day = (date: string, free: string[], busy: string[] = []): SlotDay => ({
  date,
  isWorkingDay: free.length + busy.length > 0,
  slots: [
    ...busy.map((t) => ({ startsAt: `${date}T${t}:00+02:00`, available: false })),
    ...free.map((t) => ({ startsAt: `${date}T${t}:00+02:00`, available: true })),
  ].sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
});

describe('слоти на клієнті', () => {
  const days = [
    day('2027-01-13', [], ['18:30']),
    day('2027-01-14', ['10:30', '11:00', '11:30'], ['10:00']),
    day('2027-01-15', ['08:00']),
  ];

  it('AC-M0-09 перший вільний слот і підпис табла «завтра, 10:30»', () => {
    const first = firstFreeSlot(days);
    expect(first).toEqual({ startsAt: '2027-01-14T10:30:00+02:00', date: '2027-01-14' });
    expect(slotLabel(first!, '2027-01-13')).toBe('завтра, 10:30');
    expect(firstFreeSlot([day('2027-01-13', [], ['10:00'])])).toBeNull();
  });

  it('D-043 кнопка рядка філії: сьогодні — лише час, інший день — з днем', () => {
    const s = (date: string, t: string) => ({ date, startsAt: `${date}T${t}:00+02:00` });
    expect(bookButtonLabel(s('2027-01-13', '12:30'), '2027-01-13')).toBe('Записатися на 12:30');
    expect(bookButtonLabel(s('2027-01-14', '08:00'), '2027-01-13')).toBe(
      'Записатися на завтра, 08:00',
    );
    expect(bookButtonLabel(s('2027-01-15', '10:00'), '2027-01-13')).toBe('Записатися на пт, 10:00');
    expect(bookButtonLabel(s('2027-01-22', '10:00'), '2027-01-13')).toBe(
      'Записатися на 22 січня, 10:00',
    );
    expect(dayLabel('2027-01-15', '2027-01-13')).toBe('пт, 15 січня');
  });

  it('AC-M3-06 найближчі вільні після зайнятого 10:00 — 10:30 і 11:00; наступна дата з місцями', () => {
    expect(nearestFreeSlots(days, '2027-01-14T10:00:00+02:00')).toEqual([
      '2027-01-14T10:30:00+02:00',
      '2027-01-14T11:00:00+02:00',
    ]);
    expect(nextDateWithSlots(days, '2027-01-13')).toBe('2027-01-14');
    expect(nextDateWithSlots(days, '2027-01-15')).toBeNull();
  });

  it('вільний момент порівнюється за часом, не за рядком ISO', () => {
    expect(isSlotFree(days, '2027-01-14T08:30:00.000Z')).toBe(true);
    expect(isSlotFree(days, '2027-01-14T10:00:00+02:00')).toBe(false);
    expect(isSlotFree(days, 'не дата')).toBe(false);
  });
});
