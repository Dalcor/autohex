import { z } from 'zod';

/**
 * Каталог послуг (docs/spec.md, M1). Ціна — за роботу, цілі гривні (D-010).
 * FIXED — точна ціна («700 ₴»), FROM — мінімальна («від 450 ₴»); `priceUah = 0` — «безкоштовно».
 */
export const priceTypes = ['FIXED', 'FROM'] as const;
export const priceTypeSchema = z.enum(priceTypes);
export type PriceType = z.infer<typeof priceTypeSchema>;

/** Послуга в публічному каталозі. Неактивних послуг API не віддає (AC-M1-02). */
export const serviceSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  priceType: priceTypeSchema,
  priceUah: z.number().int().nonnegative(),
  durationMin: z.number().int().positive(),
  isPopular: z.boolean(),
});
export type Service = z.infer<typeof serviceSchema>;

export const serviceCategorySchema = z.object({
  slug: z.string(),
  name: z.string(),
  services: z.array(serviceSchema),
});
export type ServiceCategory = z.infer<typeof serviceCategorySchema>;

/** Відповідь GET /services: категорії й послуги за `sortOrder`, лише активні, без порожніх категорій. */
export const servicesResponseSchema = z.object({
  categories: z.array(serviceCategorySchema),
});
export type ServicesResponse = z.infer<typeof servicesResponseSchema>;
