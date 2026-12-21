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
