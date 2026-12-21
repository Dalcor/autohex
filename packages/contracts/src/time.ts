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

// ── Дати й час у Києві для слотів запису (M3) ───────────────────────────────────

/** Місяці в родовому відмінку: «14 січня». Індекс 0 = січень. */
export const MONTHS_GENITIVE = [
  'січня',
  'лютого',
  'березня',
  'квітня',
  'травня',
  'червня',
  'липня',
  'серпня',
  'вересня',
  'жовтня',
  'листопада',
  'грудня',
] as const;

const kyivFull = new Intl.DateTimeFormat('en-GB', {
  timeZone: BUSINESS_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

type KyivParts = { year: number; month: number; day: number; hour: number; minute: number };

function kyivPartsOf(at: Date): KyivParts {
  const p = Object.fromEntries(kyivFull.formatToParts(at).map((x) => [x.type, x.value]));
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Дата в Києві як ключ «YYYY-MM-DD» (день, до якого належить момент для клієнта). */
export function kyivDateKey(at: Date): string {
  const p = kyivPartsOf(at);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Хвилини від півночі в Києві. */
export function kyivMinutes(at: Date): number {
  const p = kyivPartsOf(at);
  return p.hour * 60 + p.minute;
}

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** «2027-01-13» → [2027, 1, 13]; невалідний ключ — помилка (ключі приходять уже перевірені схемою). */
function splitDateKey(key: string): [number, number, number] {
  const m = DATE_KEY.exec(key);
  if (!m) throw new Error(`Невалідна дата: ${key}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** Чи це справжня календарна дата «YYYY-MM-DD» (а не 2027-02-30). */
export function isValidDateKey(key: string): boolean {
  if (!DATE_KEY.test(key)) return false;
  const [y, m, d] = splitDateKey(key);
  const at = new Date(Date.UTC(y, m - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === m - 1 && at.getUTCDate() === d;
}

/** Календарний зсув дати: addDays('2027-01-31', 1) → '2027-02-01'. */
export function addDays(key: string, days: number): string {
  const [y, m, d] = splitDateKey(key);
  const at = new Date(Date.UTC(y, m - 1, d + days));
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}`;
}

/** Кількість днів між датами: daysBetween('2027-01-13', '2027-01-15') → 2. */
export function daysBetween(from: string, to: string): number {
  const [y1, m1, d1] = splitDateKey(from);
  const [y2, m2, d2] = splitDateKey(to);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** ISO-день тижня дати (1 = пн … 7 = нд). */
export function weekdayOfDateKey(key: string): number {
  const [y, m, d] = splitDateKey(key);
  const js = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return js === 0 ? 7 : js;
}

/**
 * Момент «дата + хвилини від півночі» за київським часом → UTC Date.
 * Зсув Києва (UTC+2 / UTC+3) береться з Intl, тому перехід на літній час враховано.
 */
export function kyivLocalToUtc(key: string, minutes: number): Date {
  const [y, m, d] = splitDateKey(key);
  const wall = Date.UTC(y, m - 1, d, 0, minutes);
  const offsetAt = (t: number) => {
    const p = kyivPartsOf(new Date(t));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t;
  };
  let utc = wall - offsetAt(wall);
  // Біля переходу на літній/зимовий час зсув у точці результату може відрізнятися — уточнюємо раз.
  const corrected = wall - offsetAt(utc);
  if (corrected !== utc) utc = corrected;
  return new Date(utc);
}

/** «10:00» за Києвом. */
export function formatKyivTime(at: Date): string {
  const p = kyivPartsOf(at);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** «чт, 14 січня» для дати-ключа. */
export function formatDateKey(key: string): string {
  const [, m, d] = splitDateKey(key);
  return `${WEEKDAY_SHORT[weekdayOfDateKey(key)]}, ${d} ${MONTHS_GENITIVE[m - 1]}`;
}

/** «чт, 14 січня, 10:00» за Києвом (docs/spec.md, 0.1). */
export function formatKyivDateTime(at: Date): string {
  return `${formatDateKey(kyivDateKey(at))}, ${formatKyivTime(at)}`;
}

/** ISO 8601 з київським зсувом: «2027-01-14T10:00:00+02:00» — так слот читається і в URL (?slot=). */
export function kyivIso(at: Date): string {
  const p = kyivPartsOf(at);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  const offsetMin = Math.round((wall - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
  const sign = offsetMin >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  return (
    `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}:00` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}
