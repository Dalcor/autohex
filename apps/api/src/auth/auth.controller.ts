import { apiMessages, loginSchema, type AuthResponse, type Login } from '@autohex/contracts';
import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiException } from '../common/api-exception';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import {
  byIp,
  RateLimit,
  RateLimitGuard,
  RateLimitStore,
  type RateLimitRule,
} from '../rate-limit/rate-limit';
import { AuthService } from './auth.service';
import { clearSessionCookie, readSessionToken, setSessionCookie } from './session-cookie';

/**
 * Ключ ліміту входу — email+IP (docs/spec.md 0.5). Guard працює до ZodValidationPipe,
 * тому email нормалізуємо тут так само, як loginSchema: без пробілів, у нижньому регістрі.
 */
export const loginRateLimit: RateLimitRule = {
  name: 'auth-login',
  limit: 10,
  windowMs: 15 * 60 * 1000,
  key: (req) => {
    const raw: unknown = (req.body as Record<string, unknown> | undefined)?.email;
    const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    return email ? `${email}|${byIp(req)}` : null;
  },
};

/**
 * Другий ліміт — на IP незалежно від email (D-412): кожна спроба коштує scrypt, і перебір різних email з одного IP
 * не має навантажувати API без меж. Успішний вхід цю спробу повертає, невдалі — рахуються.
 */
export const loginIpRateLimit: RateLimitRule = {
  name: 'auth-login-ip',
  limit: 50,
  windowMs: 15 * 60 * 1000,
  key: byIp,
};

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimits: RateLimitStore,
  ) {}

  /**
   * 200 `{ user }` + cookie ah_session; 401 «Невірний email або пароль»;
   * 11-та спроба за 15 хв на email+IP або 51-ша невдала з IP — 429.
   */
  @Post('login')
  @HttpCode(200)
  @UseGuards(RateLimitGuard)
  @RateLimit(loginRateLimit, loginIpRateLimit)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) body: Login,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const { user, token } = await this.auth.login(body);
    // Попередня сесія цього браузера (інший користувач чи старий вхід) більше не потрібна.
    await this.auth.logout(readSessionToken(req));
    this.rateLimits.forget(loginRateLimit, req);
    this.rateLimits.refund(loginIpRateLimit, req);
    setSessionCookie(res, token);
    return { user };
  }

  /** 204, сесію видалено, cookie очищено. Без сесії — теж 204. */
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(readSessionToken(req));
    clearSessionCookie(res);
  }

  /** `{ user }` поточної сесії або 401. */
  @Get('me')
  async me(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<AuthResponse> {
    const user = await this.auth.authenticate(req, res);
    if (!user) throw ApiException.unauthorized(apiMessages.unauthorized);
    return { user };
  }
}
