import {
  CanActivate,
  ExecutionContext,
  Global,
  Injectable,
  Module,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Clock } from '../clock/clock';
import { ApiException } from '../common/api-exception';

/**
 * Правило ліміту: не більше `limit` запитів за `windowMs` на один ключ.
 * `key` повертає ключ запиту (IP, нормалізований телефон…); `null` — правило не застосовується.
 */
export type RateLimitRule = {
  name: string;
  limit: number;
  windowMs: number;
  key: (req: Request) => string | null | undefined;
};

export const RATE_LIMIT_RULES = 'autohex:rate-limit-rules';

/** IP клієнта. За проксі (Render, Vercel) — див. TRUST_PROXY у docs/setup.md. */
export const byIp = (req: Request): string => req.ip ?? req.socket.remoteAddress ?? 'unknown';

/** Телефон з тіла запиту без пробілів і дужок (до валідації Zod: guard працює раніше за pipe). */
export const byBodyPhone =
  (field = 'phone') =>
  (req: Request): string | null => {
    const raw: unknown = (req.body as Record<string, unknown> | undefined)?.[field];
    return typeof raw === 'string' && raw.trim() ? raw.replace(/[\s()-]/g, '') : null;
  };

/**
 * Позначає обробник лімітами. Разом з `@UseGuards(RateLimitGuard)`:
 * `@RateLimit({ name: 'bookings-ip', limit: 5, windowMs: HOUR, key: byIp })`.
 */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_RULES, rules);

/** In-memory сховище (D-034): ковзне вікно з мітками часу на ключ. */
@Injectable()
export class RateLimitStore {
  private readonly hits = new Map<string, number[]>();

  /** Скільки запитів з ключем було за останні `windowMs` до `now`. */
  count(key: string, windowMs: number, now: number): number {
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - windowMs);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
    return recent.length;
  }

  record(key: string, now: number): void {
    const list = this.hits.get(key) ?? [];
    list.push(now);
    this.hits.set(key, list);
  }

  reset(): void {
    this.hits.clear();
  }
}

/**
 * Перевіряє всі правила обробника. Відхилений запит не рахується — інакше клієнт,
 * що перевищив ліміт, ніколи б з нього не вийшов, повторюючи спроби.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly store: RateLimitStore,
    private readonly clock: Clock,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const rules = this.reflector.getAllAndOverride<RateLimitRule[] | undefined>(RATE_LIMIT_RULES, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rules?.length) return true;
    const req = context.switchToHttp().getRequest<Request>();
    const now = this.clock.now().getTime();

    const keys: string[] = [];
    for (const rule of rules) {
      const k = rule.key(req);
      if (!k) continue;
      const key = `${rule.name}:${k}`;
      if (this.store.count(key, rule.windowMs, now) >= rule.limit) throw ApiException.rateLimited();
      keys.push(key);
    }
    for (const key of keys) this.store.record(key, now);
    return true;
  }
}

@Global()
@Module({ providers: [RateLimitStore, RateLimitGuard], exports: [RateLimitStore, RateLimitGuard] })
export class RateLimitModule {}
