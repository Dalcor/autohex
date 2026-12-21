import { z } from 'zod';

/** Відповідь GET /health. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  db: z.enum(['up', 'down']),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

/**
 * Єдиний формат помилки API (docs/spec.md → «Загальні правила API»).
 * `message` — людською мовою, українською; клієнт показує саме його.
 * `fields` — помилки окремих полів форми.
 */
export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  fields: z.record(z.string(), z.string()).optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

/** Номер телефону України у форматі +380XXXXXXXXX. */
export const uaPhoneSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+380\d{9}$/, 'Вкажіть номер у форматі +380 XX XXX XX XX'));
