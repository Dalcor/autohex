import { z } from 'zod';
import { bookingStatusSchema, bookingStatuses, type BookingStatus } from './bookings';
import { priceTypeSchema } from './services';
import { isValidDateKey } from './time';

// ── Статуси і переходи (docs/spec.md, M5 «Статуси і переходи») ─────────────────

/** Підпис статусу в адмінці. */
export const bookingStatusLabels: Record<BookingStatus, string> = {
  NEW: 'Нова',
  CONFIRMED: 'Підтверджена',
  IN_PROGRESS: 'В роботі',
  DONE: 'Виконана',
  CANCELLED: 'Скасована',
};

/** Таби списку: множина («Нові 3»). */
export const bookingStatusTabLabels: Record<BookingStatus, string> = {
  NEW: 'Нові',
  CONFIRMED: 'Підтверджені',
  IN_PROGRESS: 'В роботі',
  DONE: 'Виконані',
  CANCELLED: 'Скасовані',
};

/** Дозволені переходи. DONE і CANCELLED — кінцеві. Інших переходів API не приймає (409). */
export const bookingStatusTransitions: Record<BookingStatus, readonly BookingStatus[]> = {
  NEW: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['DONE', 'CANCELLED'],
  DONE: [],
  CANCELLED: [],
};

export function canChangeStatus(from: BookingStatus, to: BookingStatus): boolean {
  return bookingStatusTransitions[from].includes(to);
}

/** Чи можна ще міняти заявку (статус, час). Нотатку можна писати завжди. */
export function isFinalStatus(status: BookingStatus): boolean {
  return bookingStatusTransitions[status].length === 0;
}

/** Текст кнопки переходу в статус: дієслово, що станеться. */
export const bookingStatusActionLabels: Record<Exclude<BookingStatus, 'NEW'>, string> = {
  CONFIRMED: 'Підтвердити',
  IN_PROGRESS: 'Взяти в роботу',
  DONE: 'Завершити',
  CANCELLED: 'Скасувати',
};

// ── Тексти ────────────────────────────────────────────────────────────────────

export const adminBookingMessages = {
  notFound: 'Такої заявки немає. Перевірте посилання або відкрийте список заявок.',
  emptyAll: 'Заявок ще немає. Щойно клієнт запишеться на сайті, заявка з’явиться тут.',
  emptyFiltered: 'За цими фільтрами заявок немає',
  listLoadFailed: 'Не вдалося завантажити заявки. Спробуйте ще раз.',
  bookingLoadFailed: 'Не вдалося завантажити заявку. Спробуйте ще раз.',
  noteTooLong: 'Нотатка — до 1000 символів',
  noteSaveFailed: 'Не вдалося зберегти нотатку. Спробуйте ще раз.',
  reasonTooLong: 'Причина — до 500 символів',
  statusChangeFailed: 'Не вдалося змінити статус. Спробуйте ще раз.',
  statusFilter: 'Невідомий статус у фільтрі',
  dateRange: 'Дата «по» має бути не раніше дати «з»',
  date: 'Дата у форматі РРРР-ММ-ДД',
  nothingToUpdate: 'Немає змін для збереження',
  startsAt: 'Оберіть дату і час',
  rescheduleFinal: 'Виконану чи скасовану заявку не можна перенести.',
  createdByClient: 'Створено клієнтом',
} as const;

/** 409 на кінцевий статус (docs/spec.md, M5 «API»): «Заявку зі статусом „Виконана“ не можна змінити». */
export function finalStatusMessage(status: BookingStatus): string {
  return `Заявку зі статусом „${bookingStatusLabels[status]}“ не можна змінити.`;
}

/** 409 на перехід, якого немає в таблиці (напр. «Нова» → «Виконана»). */
export function forbiddenTransitionMessage(from: BookingStatus, to: BookingStatus): string {
  return `Заявку зі статусом „${bookingStatusLabels[from]}“ не можна перевести в „${bookingStatusLabels[to]}“.`;
}

/** 409, коли інший адміністратор уже перевів заявку в цей статус. */
export function sameStatusMessage(status: BookingStatus): string {
  return `Заявка вже має статус „${bookingStatusLabels[status]}“. Оновіть сторінку.`;
}

/**
 * Адмінка після 409: заявку вже змінили, картка показує свіжі дані — пояснюємо, що сталося, без «оновіть сторінку».
 */
export function changedByOtherMessage(status: BookingStatus): string {
  return `Інший адміністратор уже змінив статус на «${bookingStatusLabels[status]}». Перевірте і виберіть дію ще раз.`;
}

/** Тост після зміни статусу: «Статус змінено: Підтверджена». */
export function statusChangedToast(status: BookingStatus): string {
  return `Статус змінено: ${bookingStatusLabels[status]}`;
}

// ── GET /admin/bookings ───────────────────────────────────────────────────────

export const adminBookingSorts = ['startsAt', '-startsAt', 'createdAt', '-createdAt'] as const;
export type AdminBookingSort = (typeof adminBookingSorts)[number];

export const ADMIN_BOOKINGS_PAGE_SIZE = 20;

const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);
const dateKeySchema = z.string().refine(isValidDateKey, adminBookingMessages.date);

/**
 * Квері списку: `status=NEW,CONFIRMED` (без нього — усі статуси), `branch=<slug>`, `dateFrom`/`dateTo` —
 * дати візиту в Києві включно, `q` — номер, 4+ цифри телефону або ім’я.
 */
export const adminBookingsQuerySchema = z
  .object({
    status: z.preprocess(
      (v) => (typeof v === 'string' && v.trim() !== '' ? v.split(',').map((s) => s.trim()) : v),
      z
        .array(z.enum(bookingStatuses, { error: adminBookingMessages.statusFilter }))
        .transform((list) => [...new Set(list)])
        .optional(),
    ),
    branch: z.preprocess(emptyToUndefined, z.string().trim().min(1).max(60).optional()),
    dateFrom: z.preprocess(emptyToUndefined, dateKeySchema.optional()),
    dateTo: z.preprocess(emptyToUndefined, dateKeySchema.optional()),
    q: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(ADMIN_BOOKINGS_PAGE_SIZE),
    sort: z.preprocess(emptyToUndefined, z.enum(adminBookingSorts).default('-createdAt')),
  })
  .refine((v) => !v.dateFrom || !v.dateTo || v.dateFrom <= v.dateTo, {
    message: adminBookingMessages.dateRange,
    path: ['dateTo'],
  });
export type AdminBookingsQueryInput = z.input<typeof adminBookingsQuerySchema>;
export type AdminBookingsQuery = z.output<typeof adminBookingsQuerySchema>;

export const adminBookingListItemSchema = z.object({
  id: z.string(),
  /** «AH-1042». */
  number: z.string(),
  status: bookingStatusSchema,
  startsAt: z.iso.datetime({ offset: true }),
  branch: z.object({ slug: z.string(), name: z.string() }),
  customerName: z.string(),
  customerPhone: z.string(),
  /** «Toyota Corolla 2016». */
  car: z.string(),
  /** «Заміна передніх гальмівних колодок +1». */
  servicesSummary: z.string(),
  estimatedUah: z.number().int(),
  /** Є послуга з ціною «від» — сума показується як «від 1 150 ₴». */
  estimateFrom: z.boolean(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type AdminBookingListItem = z.infer<typeof adminBookingListItemSchema>;

export const bookingStatusCountsSchema = z.object({
  NEW: z.number().int(),
  CONFIRMED: z.number().int(),
  IN_PROGRESS: z.number().int(),
  DONE: z.number().int(),
  CANCELLED: z.number().int(),
});
export type BookingStatusCounts = z.infer<typeof bookingStatusCountsSchema>;

export const adminBookingListSchema = z.object({
  items: z.array(adminBookingListItemSchema),
  total: z.number().int(),
  page: z.number().int(),
  pageSize: z.number().int(),
  /** Лічильники табів: за тими самими філією, періодом і пошуком, але без фільтра статусу. */
  counts: bookingStatusCountsSchema,
});
export type AdminBookingList = z.infer<typeof adminBookingListSchema>;

// ── GET /admin/bookings/:id ───────────────────────────────────────────────────

export const bookingHistoryEntrySchema = z.object({
  id: z.string(),
  /** null — заявку створив клієнт на сайті (перший запис історії). */
  fromStatus: bookingStatusSchema.nullable(),
  toStatus: bookingStatusSchema,
  /** Ім’я адміністратора; null — клієнт або видалений обліковий запис. */
  author: z.string().nullable(),
  /** Причина скасування чи інший коментар до зміни. */
  note: z.string().nullable(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type BookingHistoryEntry = z.infer<typeof bookingHistoryEntrySchema>;

export const adminBookingSchema = z.object({
  id: z.string(),
  number: z.string(),
  status: bookingStatusSchema,
  startsAt: z.iso.datetime({ offset: true }),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  branch: z.object({
    slug: z.string(),
    name: z.string(),
    city: z.string(),
    address: z.string(),
    phone: z.string(),
  }),
  customer: z.object({ name: z.string(), phone: z.string(), email: z.string().nullable() }),
  car: z.object({
    make: z.string(),
    model: z.string(),
    year: z.number().int().nullable(),
    plate: z.string().nullable(),
  }),
  comment: z.string().nullable(),
  adminNote: z.string().nullable(),
  estimatedUah: z.number().int(),
  estimatedMin: z.number().int(),
  services: z.array(
    z.object({ name: z.string(), priceUah: z.number().int(), priceType: priceTypeSchema }),
  ),
  /** Від найстаршого: «Створено клієнтом», далі зміни статусу. */
  history: z.array(bookingHistoryEntrySchema),
});
export type AdminBooking = z.infer<typeof adminBookingSchema>;

// ── PATCH /admin/bookings/:id/status і PATCH /admin/bookings/:id ─────────────

export const ADMIN_NOTE_MAX = 1000;
export const STATUS_NOTE_MAX = 500;

/** Тіло PATCH …/status: новий статус і необов’язкова причина (для скасування). */
export const changeBookingStatusSchema = z.object({
  /** «Нова» теж приймається схемою: повернення в неї — недозволений перехід, 409 з поясненням (D-516). */
  status: bookingStatusSchema,
  note: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().max(STATUS_NOTE_MAX, adminBookingMessages.reasonTooLong).optional(),
  ),
});
export type ChangeBookingStatusInput = z.input<typeof changeBookingStatusSchema>;
export type ChangeBookingStatus = z.output<typeof changeBookingStatusSchema>;

/**
 * Тіло PATCH /admin/bookings/:id: нотатка (порожня → null) і/або перенесення часу.
 * Нотатка не обрізається: автозбереження йде під час друку, і пробіл у кінці — ще не кінець слова.
 */
export const updateAdminBookingSchema = z
  .object({
    adminNote: z
      .string()
      .max(ADMIN_NOTE_MAX, adminBookingMessages.noteTooLong)
      .nullable()
      .optional()
      .transform((v) => (v === undefined ? undefined : v === null || v.trim() === '' ? null : v)),
    startsAt: z.iso.datetime({ offset: true, error: adminBookingMessages.startsAt }).optional(),
  })
  .refine((v) => v.adminNote !== undefined || v.startsAt !== undefined, {
    message: adminBookingMessages.nothingToUpdate,
  });
export type UpdateAdminBookingInput = z.input<typeof updateAdminBookingSchema>;
export type UpdateAdminBooking = z.output<typeof updateAdminBookingSchema>;
