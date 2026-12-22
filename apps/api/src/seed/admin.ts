import { Logger } from '@nestjs/common';
import { hashPassword, verifyPassword } from '../auth/password';
import type { User } from '../generated/prisma/client';

/** Локальні значення з .env.example (docs/user-flows.md, «Тестові дані»). Не для продакшну. */
export const LOCAL_ADMIN = {
  email: 'admin@autohex.local',
  password: 'admin-local-only',
  name: 'Адміністратор',
} as const;

/** Паролі, що лежать у публічному репозиторії (.env.example, docs): у продакшн-базу їх не пускаємо (D-411). */
const PUBLIC_PASSWORDS = new Set<string>([LOCAL_ADMIN.password]);

type Env = Record<string, string | undefined>;

/** Те, що сід адміністратора робить з БД. PrismaClient підходить як є; у тестах — test/fake-prisma.ts. */
export type AdminSeedDb = {
  user: {
    findUnique(args: {
      where: { email: string };
    }): Promise<Pick<User, 'id' | 'passwordHash' | 'role'> | null>;
    create(args: {
      data: Pick<User, 'email' | 'name' | 'role'> & { passwordHash: string };
    }): Promise<unknown>;
    update(args: {
      where: { id: string };
      data: Pick<User, 'role'> & { passwordHash?: string };
    }): Promise<unknown>;
  };
  session: { deleteMany(args: { where: { userId: string } }): Promise<unknown> };
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** База на цьому комп’ютері (docker compose, CI-сервіс), а не продакшн. Немає URL — вважаємо локальною (заглушка prisma.config). */
export function isLocalDatabase(url: string | undefined): boolean {
  if (!url) return true;
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Відмова сиду: зрозуміло, що не так і що зробити (D-411). */
export class UnsafeAdminSeedError extends Error {
  constructor() {
    super(
      'Сід адміністратора зупинено: пароль з публічного репозиторію не можна записувати в продакшн-базу. ' +
        'Задайте власні ADMIN_EMAIL і ADMIN_PASSWORD (довгий випадковий пароль) і запустіть сід ще раз — docs/setup.md, «Перший адміністратор».',
    );
    this.name = 'UnsafeAdminSeedError';
  }
}

/**
 * Перший адміністратор з ADMIN_EMAIL / ADMIN_PASSWORD (docs/spec.md M4). Поза production без змінних —
 * локальні значення; у production без змінних адміністратора не створюємо (D-401).
 * Публічний пароль у production або в нелокальній базі — помилка (D-411).
 */
export function adminFromEnv(
  env: Env = process.env,
): { email: string; password: string; name: string } | null {
  const email = env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = env.ADMIN_PASSWORD;
  const name = env.ADMIN_NAME?.trim() || LOCAL_ADMIN.name;
  const production = env.NODE_ENV === 'production';
  const unsafeTarget = production || !isLocalDatabase(env.DATABASE_URL);
  if (email && password) {
    if (unsafeTarget && PUBLIC_PASSWORDS.has(password)) throw new UnsafeAdminSeedError();
    return { email, password, name };
  }
  if (production) return null;
  if (unsafeTarget) throw new UnsafeAdminSeedError();
  return { ...LOCAL_ADMIN };
}

/**
 * Ідемпотентно: немає користувача — створює ADMIN; є — гарантує роль ADMIN, а пароль оновлює,
 * лише якщо ADMIN_PASSWORD змінився (тоді й закриває старі сесії). Повторний сід нічого не ламає.
 * Зміна ADMIN_EMAIL створює ще одного адміністратора; старого запису сід не чіпає (D-401).
 */
export async function seedAdmin(prisma: AdminSeedDb, env: Env = process.env): Promise<void> {
  const admin = adminFromEnv(env);
  if (!admin) {
    new Logger('Seed').warn('ADMIN_EMAIL/ADMIN_PASSWORD не задані — адміністратора не створено.');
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
