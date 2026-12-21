import { authMessages, type AuthUser, type Login } from '@autohex/contracts';
import { Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Clock } from '../clock/clock';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../prisma/prisma.service';
import { dummyPasswordHash, verifyPassword } from './password';
import {
  clearSessionCookie,
  hashSessionToken,
  newSessionToken,
  readSessionToken,
  SESSION_TTL_MS,
  setSessionCookie,
} from './session-cookie';

/** Продовжуємо сесію не частіше за раз на добу активності — щоб не писати в БД на кожен запит. */
const RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

type UserRow = { id: string; name: string; email: string; role: AuthUser['role'] };

const toAuthUser = (u: UserRow): AuthUser => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});

/** Користувач, якого AdminAuthMiddleware вже перевірив для цього запиту. */
const admins = new WeakMap<Request, AuthUser>();
export const adminOf = (req: Request): AuthUser | undefined => admins.get(req);
export const rememberAdmin = (req: Request, user: AuthUser): void => void admins.set(req, user);

/** Вхід, вихід і перевірка сесії (docs/spec.md M4; власні сесії в БД — D-005). */
@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /**
   * Перевіряє email і пароль і створює сесію. Неіснуючий email, користувач без пароля (лише Google, M10)
   * і хибний пароль дають однакову відповідь за однаковий час (AC-M4-02).
   */
  async login(input: Login): Promise<{ user: AuthUser; token: string }> {
    const user = await this.prisma.user.findUnique({ where: { email: input.email } });
    const ok = user?.passwordHash
      ? await verifyPassword(input.password, user.passwordHash)
      : await verifyPassword(input.password, await dummyPasswordHash()).then(() => false);
    if (!user || !ok) throw ApiException.unauthorized(authMessages.invalidCredentials);

    const now = this.clock.now();
    // Прибирання: прострочені сесії цього користувача більше не потрібні.
    await this.prisma.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: now } } });
    const token = newSessionToken();
    await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
      },
    });
    return { user: toAuthUser(user), token };
  }

  /** Видаляє сесію з БД. Невідомий токен — не помилка: вихід ідемпотентний. */
  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    await this.prisma.session.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
  }

  /**
   * Сесія за токеном: немає або прострочена → null (прострочену видаляємо).
   * Активна сесія, якій більше доби, продовжується на повні 7 днів (`renewed`).
   */
  async resolve(token: string | undefined): Promise<{ user: AuthUser; renewed: boolean } | null> {
    if (!token) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: true },
    });
    if (!session) return null;
    const now = this.clock.now().getTime();
    if (session.expiresAt.getTime() <= now) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    const renewed = session.expiresAt.getTime() - now < SESSION_TTL_MS - RENEW_AFTER_MS;
    if (renewed) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { expiresAt: new Date(now + SESSION_TTL_MS) },
      });
    }
    return { user: toAuthUser(session.user), renewed };
  }

  /**
   * Користувач запиту за cookie. Продовжену сесію відновлює і в cookie (новий Max-Age);
   * недійсну cookie прибирає, щоб proxy сайту більше не пускав з нею на /admin/*.
   */
  async authenticate(req: Request, res: Response): Promise<AuthUser | null> {
    const token = readSessionToken(req);
    const result = await this.resolve(token);
    if (!result) {
      if (token) clearSessionCookie(res);
      return null;
    }
    if (result.renewed && token) setSessionCookie(res, token);
    return result.user;
  }
}
