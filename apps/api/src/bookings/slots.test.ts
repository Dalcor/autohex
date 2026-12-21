import { nearestFreeSlots, type BranchHours } from '@autohex/contracts';
import { describe, expect, it } from 'vitest';
import { branchSeeds } from '../seed/branches';
import {
  bookingWindow,
  buildSlotDays,
  isSlotStart,
  isWithinWindow,
  slotStartsForDay,
} from './slots';

function hoursOf(slug: string): BranchHours[] {
  const seed = branchSeeds.find((b) => b.slug === slug);
  if (!seed) throw new Error(slug);
  return seed.week.map((d, i) => ({
    weekday: i + 1,
    opensAt: d?.[0] ?? null,
    closesAt: d?.[1] ?? null,
  }));
}

const obolon = hoursOf('obolon');
/** «Зараз» сценаріїв: середа 2027-01-13 09:10, Київ. */
const NOW = new Date('2027-01-13T09:10:00+02:00');

const days = (overrides: Partial<Parameters<typeof buildSlotDays>[0]> = {}) =>
  buildSlotDays({
    hours: obolon,
    from: '2027-01-13',
    days: 14,
    now: NOW,
    capacity: 2,
    taken: new Map(),
    ...overrides,
  });

describe('слоти філії', () => {
  it('слоти по 30 хв від opensAt до closesAt − 30 хв (Оболонь 08:00–19:00 → 22 слоти, останній 18:30)', () => {
    const starts = slotStartsForDay(obolon, '2027-01-14');
    expect(starts).toHaveLength(22);
    expect(starts[0]?.toISOString()).toBe('2027-01-14T06:00:00.000Z');
    expect(starts.at(-1)?.toISOString()).toBe('2027-01-14T16:30:00.000Z');
  });

  it('AC-M3-07 зараз 09:10 у Києві → найраніший доступний слот сьогодні 11:30', () => {
    const today = days()[0];
    expect(today?.date).toBe('2027-01-13');
    const firstFree = today?.slots.find((s) => s.available);
    expect(firstFree?.startsAt).toBe('2027-01-13T11:30:00+02:00');
    // 11:00 — менше ніж за 2 год: є в розкладі, але недоступний.
    expect(today?.slots.find((s) => s.startsAt === '2027-01-13T11:00:00+02:00')?.available).toBe(
      false,
    );
  });

  it('AC-M3-08 неділя для Оболоні — вихідний: isWorkingDay=false і без слотів', () => {
    const sunday = days().find((d) => d.date === '2027-01-17');
    expect(sunday).toEqual({ date: '2027-01-17', isWorkingDay: false, slots: [] });
  });

  it('AC-M3-04 місткість 2 і дві активні заявки на 10:00 завтра → слот 10:00 недоступний, 10:30 вільний', () => {
    const ten = new Date('2027-01-14T10:00:00+02:00').getTime();
    const thursday = days({ taken: new Map([[ten, 2]]) }).find((d) => d.date === '2027-01-14');
    const at = (hhmm: string) =>
      thursday?.slots.find((s) => s.startsAt === `2027-01-14T${hhmm}:00+02:00`);
    expect(at('10:00')?.available).toBe(false);
    expect(at('10:30')?.available).toBe(true);
    // Одна заявка з двох місць — слот ще вільний.
    const one = days({ taken: new Map([[ten, 1]]) }).find((d) => d.date === '2027-01-14');
    expect(one?.slots.find((s) => s.startsAt === '2027-01-14T10:00:00+02:00')?.available).toBe(
      true,
    );
  });

  it('найпізніша дата — +30 днів: 12 лютого ще доступне, 13 лютого — ні', () => {
    const { lastDate } = bookingWindow(NOW);
    expect(lastDate).toBe('2027-02-12');
    const tail = days({ from: '2027-02-12', days: 2 });
    expect(tail[0]?.slots.some((s) => s.available)).toBe(true);
    expect(tail[1]?.isWorkingDay).toBe(true);
    expect(tail[1]?.slots.every((s) => !s.available)).toBe(true);
  });

  it('isSlotStart: лише кратні 30 хв у робочі години; вихідний і 19:00 — ні', () => {
    expect(isSlotStart(obolon, new Date('2027-01-14T10:00:00+02:00'))).toBe(true);
    expect(isSlotStart(obolon, new Date('2027-01-14T18:30:00+02:00'))).toBe(true);
    expect(isSlotStart(obolon, new Date('2027-01-14T19:00:00+02:00'))).toBe(false);
    expect(isSlotStart(obolon, new Date('2027-01-14T10:15:00+02:00'))).toBe(false);
    expect(isSlotStart(obolon, new Date('2027-01-14T07:30:00+02:00'))).toBe(false);
    expect(isSlotStart(obolon, new Date('2027-01-17T10:00:00+02:00'))).toBe(false);
    expect(isWithinWindow(new Date('2027-01-13T11:00:00+02:00'), NOW)).toBe(false);
    expect(isWithinWindow(new Date('2027-01-13T11:30:00+02:00'), NOW)).toBe(true);
  });

  it('найближчі вільні після зайнятого 10:00 — 10:30 і 11:00 (текст 409, F-04)', () => {
    const ten = new Date('2027-01-14T10:00:00+02:00');
    const list = nearestFreeSlots(days({ taken: new Map([[ten.getTime(), 2]]) }), ten);
    expect(list.map((d) => new Date(d).toISOString())).toEqual([
      '2027-01-14T08:30:00.000Z',
      '2027-01-14T09:00:00.000Z',
    ]);
  });
});
