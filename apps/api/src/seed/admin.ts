import { hashPassword, verifyPassword } from '../auth/password';
import type { UserRole } from '@autohex/contracts';

/** Локальні значення з .env.example (docs/user-flows.md, «Тестові дані»). Не для продакшну. */
export const LOCAL_ADMIN = {
  email: 'admin@autohex.local',
  password: 'admin-local-only',
  name: 'Адміністратор',
} as const;

type Env = Record<string, string | undefined>;

/** Те, що сід адміністратора робить з БД. PrismaClient підходить як є; у тестах — test/fake-prisma.ts. */
export type AdminSeedDb = {
  user: {
    findUnique(args: {
      where: { email: string };
    }): Promise<{ id: string; passwordHash: string | null; role: UserRole } | null>;
    create(args: {
      data: { email: string; name: string; role: UserRole; passwordHash: string };
    }): Promise<unknown>;
    update(args: {
      where: { id: string };
      data: { role: UserRole; passwordHash?: string };
    }): Promise<unknown>;
  };
  session: { deleteMany(args: { where: { userId: string } }): Promise<unknown> };
};

/**
 * Перший адміністратор з ADMIN_EMAIL / ADMIN_PASSWORD (docs/spec.md M4). Поза production без змінних —
 * локальні значення; у production без змінних адміністратора не створюємо (D-401).
 */
export function adminFromEnv(
  env: Env = process.env,
): { email: string; password: string; name: string } | null {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;
  const name = env.ADMIN_NAME?.trim() || LOCAL_ADMIN.name;
  if (email && password) return { email, password, name };
  if (env.NODE_ENV === 'production') return null;
  return { ...LOCAL_ADMIN };
}

/**
 * Ідемпотентно: немає користувача — створює ADMIN; є — гарантує роль ADMIN, а пароль оновлює,
 * лише якщо ADMIN_PASSWORD змінився (тоді й закриває старі сесії). Повторний сід нічого не ламає.
 */
export async function seedAdmin(prisma: AdminSeedDb, env: Env = process.env): Promise<void> {
  const admin = adminFromEnv(env);
  if (!admin) {
    console.warn('Сід: ADMIN_EMAIL/ADMIN_PASSWORD не задані — адміністратора не створено.');
    return;
  }
  const existing = await prisma.user.findUnique({ where: { email: admin.email } });
  if (!existing) {
    await prisma.user.create({
      data: {
        email: admin.email,
        name: admin.name,
        role: 'ADMIN',
        passwordHash: await hashPassword(admin.password),
      },
    });
    return;
  }
  const samePassword =
    existing.passwordHash !== null && (await verifyPassword(admin.password, existing.passwordHash));
  if (samePassword && existing.role === 'ADMIN') return;
  await prisma.user.update({
    where: { id: existing.id },
    data: {
      role: 'ADMIN',
      ...(samePassword ? {} : { passwordHash: await hashPassword(admin.password) }),
    },
  });
  if (!samePassword) await prisma.session.deleteMany({ where: { userId: existing.id } });
}
