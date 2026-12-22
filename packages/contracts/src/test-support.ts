import { z } from 'zod';

/**
 * Лист, «надісланий» mock-поштою. Доступний лише в NODE_ENV=test через GET /__test__/mail
 * (docs/user-flows.md, «Тестові дані»).
 */
export const testMailSchema = z.object({
  to: z.string(),
  subject: z.string(),
  text: z.string(),
  html: z.string().optional(),
  sentAt: z.iso.datetime({ offset: true }),
});
export type TestMail = z.infer<typeof testMailSchema>;

export const testMailListSchema = z.object({ items: z.array(testMailSchema) });
export type TestMailList = z.infer<typeof testMailListSchema>;

/** Назва заголовка, яким e2e фіксує «зараз» для API (лише NODE_ENV=test). */
export const TEST_NOW_HEADER = 'x-test-now';

/**
 * Заголовок e2e (лише E2E_FORWARD_TEST_NOW=1 у web): сервер Next не завантажує дані наперед, і блок
 * бере їх у браузері — тоді тест може перехопити `/api/*` і перевірити скелетон, порожній стан і помилку (D-200).
 */
export const TEST_CLIENT_FETCH_HEADER = 'x-test-client-fetch';

/**
 * POST /__test__/bookings (лише NODE_ENV=test): заповнити слоти напряму в БД, минаючи ліміти й перевірки,
 * — підготовка F-04, F-06, F-12 («усі слоти четверга зайняті»). `count` — скільки заявок на кожен час.
 */
export const testBookingsSchema = z.object({
  branchSlug: z.string().min(1),
  startsAt: z
    .array(z.iso.datetime({ offset: true }))
    .min(1)
    .max(200),
  count: z.number().int().min(1).max(10).default(1),
  status: z.enum(['NEW', 'CONFIRMED', 'IN_PROGRESS', 'DONE', 'CANCELLED']).default('NEW'),
});
export type TestBookingsInput = z.input<typeof testBookingsSchema>;

/** Рядок GET /__test__/bookings (лише NODE_ENV=test). */
export type TestBookingRow = {
  number: number;
  status: string;
  /** Час у Києві з поясом: «2027-01-14T10:00:00+02:00». */
  startsAt: string;
  branchSlug: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  comment: string | null;
  estimatedUah: number;
  services: string[];
};
