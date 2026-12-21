/**
 * Час бізнесу (docs/spec.md 0.1, D-021): усе, що залежить від «зараз» у Києві, — тут, щоб API (статус філій, слоти M3)
 * і web (виділення сьогоднішнього дня, формат дат) рахували однаково.
 */
export const BUSINESS_TZ = 'Europe/Kyiv';

/** Короткі назви днів, індекс = ISO-день (1 = пн … 7 = нд); індекс 0 порожній. */
export const WEEKDAY_SHORT = ['', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'нд'] as const;

/** Повні назви днів, індекс = ISO-день. */
export const WEEKDAY_NAMES = [
  '',
  'Понеділок',
  'Вівторок',
  'Середа',
  'Четвер',
  'П’ятниця',
  'Субота',
  'Неділя',
] as const;

const ISO_WEEKDAY: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

const kyivParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TZ,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** Локальний день тижня (1 = пн … 7 = нд) і хвилини від півночі в Києві. */
export function kyivClock(now: Date): { weekday: number; minutes: number } {
  const parts = Object.fromEntries(kyivParts.formatToParts(now).map((p) => [p.type, p.value]));
  const weekday = ISO_WEEKDAY[parts.weekday ?? ''];
  if (!weekday) throw new Error(`Невідомий день тижня: ${parts.weekday}`);
  return { weekday, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

/** «08:00» → 480. */
export function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
