import { z } from 'zod';

/** Відповідь GET /health. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  db: z.enum(['up', 'down']),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

/** Коди помилок API (docs/spec.md, 0.2). */
export const apiErrorCodes = [
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'CONFLICT',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'RATE_LIMITED',
  'INTERNAL',
] as const;
export const apiErrorCodeSchema = z.enum(apiErrorCodes);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

/**
 * Єдиний формат помилки API (docs/spec.md, 0.2).
 * `message` — людською мовою, українською; клієнт показує саме його.
 * `fields` — помилки окремих полів форми: шлях поля через крапку → текст помилки.
 */
export const apiErrorSchema = z.object({
  code: apiErrorCodeSchema,
  message: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

/**
 * Стандартні тексти помилок. Одне джерело для API і web, щоб клієнт бачив однакові слова
 * незалежно від того, де виникла помилка (скіл ui-states).
 */
export const apiMessages = {
  validation: 'Перевірте виділені поля.',
  badJson: 'Не вдалося прочитати дані форми. Оновіть сторінку і спробуйте ще раз.',
  tooLarge: 'Забагато тексту в одному запиті. Скоротіть коментар і спробуйте ще раз.',
  notFound: 'Такої сторінки або запису немає.',
  unauthorized: 'Увійдіть, щоб продовжити.',
  forbidden: 'Недостатньо прав для цієї дії.',
  conflict: 'Дані щойно змінились. Оновіть сторінку і спробуйте ще раз.',
  rateLimited: 'Забагато спроб. Спробуйте пізніше.',
  internal: 'Щось пішло не так. Спробуйте ще раз за хвилину.',
  network: 'Немає з’єднання з сервером. Перевірте інтернет і спробуйте ще раз.',
  loadFailed: 'Не вдалося завантажити дані. Спробуйте ще раз.',
} as const;

/** Номер телефону України у форматі +380XXXXXXXXX. */
export const uaPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+380\d{9}$/, 'Вкажіть номер у форматі +380 XX XXX XX XX'));
