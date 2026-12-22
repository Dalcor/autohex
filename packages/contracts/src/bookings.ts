import { z } from 'zod';
import { priceTypeSchema } from './services';
import { formatDateKey, formatKyivTime, isValidDateKey, kyivDateKey } from './time';

// ── Правила слотів (docs/spec.md, M3) ────────────────────────────────────────

/** Слот — 30 хв, час приїзду авто (D-009). */
export const SLOT_MINUTES = 30;
/** Найраніший слот — не раніше ніж через 2 години від «зараз» у Києві. */
export const MIN_LEAD_MINUTES = 120;
/** Найпізніша дата запису — сьогодні + 30 днів. */
export const BOOKING_HORIZON_DAYS = 30;
/** Скільки днів показує стрічка дат кроку «Дата і час». */
export const DAY_STRIP_DAYS = 14;
/** Скільки днів максимум повертає GET /branches/:slug/slots за один запит (сьогодні + 30). */
export const MAX_SLOT_DAYS = BOOKING_HORIZON_DAYS + 1;
/** Найбільше послуг в одному записі (перевіряє і API, і крок «Послуги»). */
export const MAX_BOOKING_SERVICES = 10;

/** Статуси заявки (docs/spec.md, M3/M5). Місце в слоті займають лише активні. */
export const bookingStatuses = ['NEW', 'CONFIRMED', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const;
export const bookingStatusSchema = z.enum(bookingStatuses);
export type BookingStatus = z.infer<typeof bookingStatusSchema>;
export const ACTIVE_BOOKING_STATUSES = ['NEW', 'CONFIRMED', 'IN_PROGRESS'] as const;

/** Заголовок ідемпотентності POST /bookings: повтор з тим самим ключем не створює другу заявку (24 год). */
export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';
/** Допустимий ключ ідемпотентності: 8–100 символів A–Z, a–z, 0–9, «-», «_». Інший → 400. */
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;

/** Номер, який бачить клієнт: 1042 → «AH-1042». */
export function formatBookingNumber(n: number): string {
  return `AH-${n}`;
}

// ── Телефон ────────────────────────────────────────────────────────────────────

/**
 * Номер, як його вводять у нас («067 123 45 67», «380671234567», «+38 (067) 123-45-67»), → «+380671234567».
 * Нерозпізнаний рядок повертається як є (без пробілів по краях) — його відхилить схема з людським текстом.
 */
export function normalizeUaPhone(raw: string): string {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('380')) return `+${digits}`;
  if (digits.length === 10 && digits.startsWith('0')) return `+38${digits}`;
  if (digits.length === 9 && !trimmed.startsWith('+')) return `+380${digits}`;
  return trimmed;
}

/** «+380671234567» → «+380 67 123 45 67» (маска поля, AC-M3-03). Інше — як є. */
export function formatUaPhone(value: string): string {
  const e164 = normalizeUaPhone(value);
  const m = /^\+380(\d{2})(\d{3})(\d{2})(\d{2})$/.exec(e164);
  return m ? `+380 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : value.trim();
}

// ── Тексти, які бачить клієнт ─────────────────────────────────────────────────

export const bookingMessages = {
  name: 'Вкажіть ім’я',
  phoneEmpty: 'Вкажіть номер телефону',
  phone: 'Вкажіть номер у форматі +380 XX XXX XX XX',
  email: 'Перевірте email, напр. olena@gmail.com',
  make: 'Вкажіть марку авто',
  model: 'Вкажіть модель авто',
  year: 'Рік — числом від 1980',
  yearMax: 'Рік — не пізніше наступного',
  plate: 'Держномер — до 12 символів',
  comment: 'Коментар — до 500 символів',
  consent: 'Потрібна ваша згода на обробку даних',
  branch: 'Оберіть філію',
  services: 'Оберіть хоча б одну послугу',
  servicesMax: 'Не більше 10 послуг в одному записі',
  servicesUnavailable: 'Деяких послуг уже немає в прайсі. Оберіть послуги ще раз.',
  startsAt: 'Оберіть дату і час',
  branchNotFound: 'Такої філії немає',
  bookingNotFound: 'Такого запису немає. Перевірте посилання або запишіться ще раз.',
  /** Слот з посилання (?slot=) уже зайнятий або минув — крок «Дата і час». */
  slotFromLinkTaken: 'Цей час уже зайняли. Оберіть інший.',
} as const;

/**
 * 409 на зайнятий слот (AC-M3-05): «Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:00, 10:30.»
 * `nearest` — уже сформований перелік (`formatNearestSlots`), порожній — без переліку.
 */
export function slotTakenMessage(nearest: string): string {
  return nearest
    ? `Цей час щойно зайняли. Оберіть інший — найближчі вільні: ${nearest}.`
    : 'Цей час щойно зайняли. Оберіть інший.';
}

/** 409 на час, якого вже немає в розкладі (минув, поза графіком, далі ніж 30 днів). */
export function slotUnavailableMessage(nearest: string): string {
  return nearest
    ? `Цей час уже недоступний. Оберіть інший — найближчі вільні: ${nearest}.`
    : 'Цей час уже недоступний. Оберіть інший.';
}

/** 409 на дубль: той самий телефон на той самий час у тій самій філії (D-302: «номер запису», D-027). */
export function duplicateBookingMessage(number: string): string {
  return `Ви вже записані на цей час. Номер запису ${number}.`;
}

// ── Слоти: GET /branches/:slug/slots ─────────────────────────────────────────

/** Квері слотів: `from` — дата в Києві (за замовчуванням сьогодні), `days` — 1…31 (за замовчуванням 14). */
export const slotsQuerySchema = z.object({
  from: z.string().refine(isValidDateKey, 'Дата у форматі РРРР-ММ-ДД').optional(),
  days: z.coerce
    .number({ error: 'Кількість днів — числом' })
    .int('Кількість днів — цілим числом')
    .min(1, 'Щонайменше 1 день')
    .max(MAX_SLOT_DAYS, `Не більше ${MAX_SLOT_DAYS} днів`)
    .default(DAY_STRIP_DAYS),
});
export type SlotsQuery = z.infer<typeof slotsQuerySchema>;

export const slotSchema = z.object({
  startsAt: z.iso.datetime({ offset: true }),
  /** false — слот минув, зарано (менше 2 год) або заповнений; UI показує лише вільні. */
  available: z.boolean(),
});
export type Slot = z.infer<typeof slotSchema>;

export const slotDaySchema = z.object({
  /** «2027-01-14», дата в Києві. */
  date: z.string(),
  isWorkingDay: z.boolean(),
  slots: z.array(slotSchema),
});
export type SlotDay = z.infer<typeof slotDaySchema>;

export const slotsResponseSchema = z.object({ days: z.array(slotDaySchema) });
export type SlotsResponse = z.infer<typeof slotsResponseSchema>;

// ── Запис: POST /bookings ──────────────────────────────────────────────────────

/** Порожній рядок необов’язкового поля → undefined (у БД — null, а не ''). */
const emptyToUndefined = (v: string | undefined) => (v ? v : undefined);

const yearSchema = z.preprocess(
  (v) => {
    if (v === '' || v === null || v === undefined) return undefined;
    return typeof v === 'string' ? Number(v.trim()) : v;
  },
  z
    .number({ error: bookingMessages.year })
    .int(bookingMessages.year)
    .min(1980, bookingMessages.year)
    // Межа рахується під час перевірки (API працює й після Нового року) і за київським календарем,
    // а не за поясом сервера: 31 грудня після 22:00 UTC у Києві вже новий рік.
    .refine((y) => y <= Number(kyivDateKey(new Date()).slice(0, 4)) + 1, bookingMessages.yearMax)
    .optional(),
);

export const bookingPhoneSchema = z
  .string({ error: bookingMessages.phoneEmpty })
  .trim()
  .min(1, bookingMessages.phoneEmpty)
  .transform(normalizeUaPhone)
  .pipe(z.string().regex(/^\+380\d{9}$/, bookingMessages.phone));

/**
 * Дані кроку «Авто і контакти» (форма RHF) — і та сама частина тіла POST /bookings.
 * Одна схема для форми й API (скіл code-rules).
 */
export const bookingDetailsSchema = z.object({
  customer: z.object({
    name: z
      .string({ error: bookingMessages.name })
      .trim()
      .min(1, bookingMessages.name)
      .max(80, 'Ім’я — до 80 символів'),
    phone: bookingPhoneSchema,
    email: z
      .string()
      .trim()
      .refine((v) => v === '' || z.email().safeParse(v).success, bookingMessages.email)
      .optional()
      .transform(emptyToUndefined),
  }),
  car: z.object({
    make: z
      .string({ error: bookingMessages.make })
      .trim()
      .min(1, bookingMessages.make)
      .max(40, 'Марка — до 40 символів'),
    model: z
      .string({ error: bookingMessages.model })
      .trim()
      .min(1, bookingMessages.model)
      .max(60, 'Модель — до 60 символів'),
    year: yearSchema,
    plate: z.string().trim().max(12, bookingMessages.plate).optional().transform(emptyToUndefined),
  }),
  comment: z
    .string()
    .trim()
    .max(500, bookingMessages.comment)
    .optional()
    .transform(emptyToUndefined),
  consent: z
    .boolean({ error: bookingMessages.consent })
    .refine((v) => v === true, bookingMessages.consent),
  /** Honeypot (docs/spec.md, 0.5): приховане поле, людина його не бачить. Заповнене → 201 без збереження. */
  website: z.string().max(200).optional(),
});
export type BookingDetailsInput = z.input<typeof bookingDetailsSchema>;
export type BookingDetails = z.output<typeof bookingDetailsSchema>;

/** Тіло POST /bookings (docs/spec.md, M3 «API»). */
export const createBookingSchema = bookingDetailsSchema.extend({
  branchSlug: z.string({ error: bookingMessages.branch }).trim().min(1, bookingMessages.branch),
  serviceSlugs: z
    .array(z.string().trim().min(1), { error: bookingMessages.services })
    .min(1, bookingMessages.services)
    .max(MAX_BOOKING_SERVICES, bookingMessages.servicesMax)
    .transform((list) => [...new Set(list)]),
  startsAt: z.iso.datetime({ offset: true, error: bookingMessages.startsAt }),
});
export type CreateBookingInput = z.input<typeof createBookingSchema>;
export type CreateBooking = z.output<typeof createBookingSchema>;

/** Філія в підтвердженні запису: куди і як доїхати. */
export const bookingBranchSchema = z.object({
  name: z.string(),
  address: z.string(),
  lat: z.number(),
  lng: z.number(),
  phone: z.string(),
});
export type BookingBranch = z.infer<typeof bookingBranchSchema>;

/** 201 POST /bookings. */
export const createBookingResponseSchema = z.object({
  number: z.string(),
  publicToken: z.string(),
  startsAt: z.iso.datetime({ offset: true }),
  branch: bookingBranchSchema,
});
export type CreateBookingResponse = z.infer<typeof createBookingResponseSchema>;

/** GET /bookings/public/:token — сторінка успіху. Без телефону й email клієнта. */
export const publicBookingSchema = z.object({
  number: z.string(),
  status: bookingStatusSchema,
  startsAt: z.iso.datetime({ offset: true }),
  branch: bookingBranchSchema.extend({ slug: z.string(), city: z.string() }),
  services: z.array(
    z.object({ name: z.string(), priceUah: z.number().int(), priceType: priceTypeSchema }),
  ),
  estimatedUah: z.number().int(),
  estimatedMin: z.number().int(),
});
export type PublicBooking = z.infer<typeof publicBookingSchema>;

/**
 * Найближчі `count` вільних слотів після моменту `after` (не включно) — для тексту 409 (API) і підсвітки
 * на кроці «Дата і час» (web, AC-M3-06). Якщо після `after` вільних немає — найближчі вільні взагалі.
 */
export function nearestFreeSlots(
  days: readonly SlotDay[],
  after: string | Date,
  count = 2,
): string[] {
  const t = new Date(after).getTime();
  const free = days.flatMap((d) => d.slots.filter((s) => s.available).map((s) => s.startsAt));
  const later = free.filter((at) => new Date(at).getTime() > t);
  return (later.length ? later : free).slice(0, count);
}

/**
 * Перелік найближчих вільних для тексту: того ж дня — лише час («10:30, 11:00»), інших днів — з днем
 * («пн, 18 січня: 08:00, 08:30»), групи — через «; ».
 */
export function formatNearestSlots(nearest: readonly string[], requestedDate: string): string {
  const groups: { date: string; times: string[] }[] = [];
  for (const iso of nearest) {
    const at = new Date(iso);
    const date = kyivDateKey(at);
    const last = groups.at(-1);
    if (last?.date === date) last.times.push(formatKyivTime(at));
    else groups.push({ date, times: [formatKyivTime(at)] });
  }
  return groups
    .map((g) =>
      g.date === requestedDate
        ? g.times.join(', ')
        : `${formatDateKey(g.date)}: ${g.times.join(', ')}`,
    )
    .join('; ');
}
