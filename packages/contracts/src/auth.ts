import { z } from 'zod';

/** Назва cookie сесії (docs/spec.md, 0.5). Її читають API і proxy сайту (`/admin/*` без cookie → вхід). */
export const SESSION_COOKIE = 'ah_session';

/** Строк сесії — 7 днів, продовжується при активності (docs/spec.md, 0.5). */
export const SESSION_TTL_DAYS = 7;

export const userRoles = ['ADMIN', 'CUSTOMER'] as const;
export const userRoleSchema = z.enum(userRoles);
export type UserRole = z.infer<typeof userRoleSchema>;

/** Тексти входу. Однакові для неіснуючого email і хибного пароля — щоб не підказувати, які email є в базі. */
export const authMessages = {
  invalidCredentials: 'Невірний email або пароль',
  emailRequired: 'Вкажіть email',
  emailFormat: 'Вкажіть email у форматі name@example.com',
  passwordRequired: 'Вкажіть пароль',
  passwordTooLong: 'Пароль задовгий: не більше 200 символів',
  notAdmin:
    'Цей обліковий запис не має доступу до адмінки. Увійдіть обліковим записом адміністратора.',
  sessionCheckFailed: 'Не вдалося перевірити вхід. Спробуйте ще раз.',
  crossSite: 'Запит прийшов не зі сторінки AutoHex. Відкрийте сайт і спробуйте ще раз.',
  logoutFailed: 'Не вдалося вийти. Спробуйте ще раз.',
} as const;

/**
 * Тіло POST /auth/login. Email — без пробілів по краях і в нижньому регістрі (так він зберігається в User.email).
 * Та сама схема валідує форму входу (RHF + zodResolver) і запит в API (ZodValidationPipe).
 */
export const loginSchema = z.object({
  email: z
    .string(authMessages.emailRequired)
    .trim()
    .min(1, authMessages.emailRequired)
    .toLowerCase()
    .pipe(z.email(authMessages.emailFormat)),
  password: z
    .string(authMessages.passwordRequired)
    .min(1, authMessages.passwordRequired)
    .max(200, authMessages.passwordTooLong),
});
export type LoginInput = z.input<typeof loginSchema>;
export type Login = z.output<typeof loginSchema>;

/** Користувач у відповідях /auth/* — без хеша пароля. */
export const authUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: userRoleSchema,
});
export type AuthUser = z.infer<typeof authUserSchema>;

/** Відповідь POST /auth/login і GET /auth/me. */
export const authResponseSchema = z.object({ user: authUserSchema });
export type AuthResponse = z.infer<typeof authResponseSchema>;
