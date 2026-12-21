import type { AuthUser } from '@autohex/contracts';
import {
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  type NestMiddleware,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ApiException } from '../common/api-exception';
import { adminOf, AuthService, rememberAdmin } from './auth.service';

/**
 * AdminGuard для всіх `/admin/*` (docs/spec.md M4, AC-M4-04): немає сесії — 401, роль не ADMIN — 403.
 * Зроблено як middleware на шлях, а не guard на контролер: працює ще до маршрутизації, тож новий
 * контролер під `/admin` (M5, M9) захищений автоматично і не може «забути» декоратор (D-402).
 */
@Injectable()
export class AdminAuthMiddleware implements NestMiddleware {
  constructor(private readonly auth: AuthService) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    const user = await this.auth.authenticate(req, res);
    if (!user) throw ApiException.unauthorized();
    if (user.role !== 'ADMIN') throw ApiException.forbidden();
    rememberAdmin(req, user);
    next();
  }
}

/**
 * Адміністратор поточного запиту в контролерах `/admin/*`:
 * `list(@CurrentAdmin() admin: AuthUser)` — напр. для історії статусів заявки (M5).
 */
export const CurrentAdmin = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  const user = adminOf(ctx.switchToHttp().getRequest<Request>());
  // Сюди не дійти без AdminAuthMiddleware; якщо контролер поза /admin — це помилка розробника, не клієнта.
  if (!user) throw ApiException.unauthorized();
  return user;
});
