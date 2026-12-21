import { z } from 'zod';

/** Час «HH:MM» (24 год) у графіку філії. */
export const hhmmSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Очікується час у форматі ГГ:ХХ');

/** Графік одного дня тижня. weekday: 1 = пн … 7 = нд (ISO). opensAt/closesAt = null — вихідний. */
export const branchHoursSchema = z.object({
  weekday: z.number().int().min(1).max(7),
  opensAt: hhmmSchema.nullable(),
  closesAt: hhmmSchema.nullable(),
});
export type BranchHours = z.infer<typeof branchHoursSchema>;

/**
 * Філія у відповіді GET /branches і GET /branches/:slug (docs/spec.md, M2).
 * `isOpenNow` і `todayLabel` рахує API за часом Europe/Kyiv.
 */
export const branchSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  city: z.string(),
  address: z.string(),
  phone: z.string(),
  lat: z.number(),
  lng: z.number(),
  hours: z.array(branchHoursSchema),
  isOpenNow: z.boolean(),
  todayLabel: z.string(),
});
export type Branch = z.infer<typeof branchSchema>;

/** GET /branches — масив активних філій у порядку sortOrder (D-202). */
export const branchListSchema = z.array(branchSchema);
export type BranchList = z.infer<typeof branchListSchema>;

/** Тексти M2, які бачить клієнт. */
export const branchMessages = {
  notFound: 'Такої філії немає',
} as const;
