import { normalizeUaPhone } from '@autohex/contracts';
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

/**
 * Ключ телефону для ліміту: лише цифри, з кодом країни. `+380 67…`, `380671…` і `0671…` дають один ключ,
 * тож ліміт «3 на годину на номер» не обійти зміною формату. Guard працює раніше за ZodValidationPipe,
 * тому номер тут ще не нормалізований `uaPhoneSchema`.
 */
export function phoneKey(raw: string): string {
  // Та сама нормалізація, що й у схемі запису: «67 123 45 67» і «+380 67…» — один номер, один ключ.
  return normalizeUaPhone(raw).replace(/\D/g, '');
}

/**
 * Телефон з тіла запиту як ключ ліміту; порожньо — правило не застосовується.
 * Шлях до поля — через аргументи: `byBodyPhone()` → `body.phone`, `byBodyPhone('customer', 'phone')` → `body.customer.phone`.
 */
export const byBodyPhone =
  (...path: string[]) =>
  (req: Request): string | null => {
    let raw: unknown = req.body;
    for (const field of path.length ? path : ['phone']) {
      raw =
        typeof raw === 'object' && raw !== null
          ? (raw as Record<string, unknown>)[field]
          : undefined;
    }
    if (typeof raw !== 'string') return null;
    const key = phoneKey(raw);
    return key || null;
  };

/** Як часто прибирати застарілі ключі: раз на стільки записів. */
const SWEEP_EVERY = 500;

/**
 * Позначає обробник лімітами. Разом з `@UseGuards(RateLimitGuard)`:
 * `@RateLimit({ name: 'bookings-ip', limit: 5, windowMs: HOUR, key: byIp })`.
 */
export const RateLimit = (...rules: RateLimitRule[]) => SetMetadata(RATE_LIMIT_RULES, rules);

/** In-memory сховище (D-034): ковзне вікно з мітками часу на ключ. */
@Injectable()
export class RateLimitStore {
  private readonly hits = new Map<string, number[]>();
  /** Найдовше вікно серед правил: мітки, старші за нього, вже нікому не потрібні. */
  private maxWindowMs = 0;
  private recordsSinceSweep = 0;

  /** Скільки запитів з ключем було за останні `windowMs` до `now`. */
  count(key: string, windowMs: number, now: number): number {
    this.maxWindowMs = Math.max(this.maxWindowMs, windowMs);
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - windowMs);
    if (recent.length) this.hits.set(key, recent);
    else this.hits.delete(key);
    return recent.length;
  }

  record(key: string, now: number, windowMs = 0): void {
    this.maxWindowMs = Math.max(this.maxWindowMs, windowMs);
    const list = this.hits.get(key) ?? [];
    list.push(now);
    this.hits.set(key, list);
    if (++this.recordsSinceSweep >= SWEEP_EVERY) this.sweep(now);
  }

  /** Видаляє ключі без свіжих міток, щоб Map не росла від разових IP і телефонів. */
  sweep(now: number): void {
    this.recordsSinceSweep = 0;
    // Вікно ще невідоме (жодного count/record з вікном) — не знаємо, що «старе», нічого не чіпаємо.
    if (this.maxWindowMs <= 0) return;
    for (const [key, list] of this.hits) {
      if (!list.some((t) => t > now - this.maxWindowMs)) this.hits.delete(key);
    }
  }

  /**
   * Забуває лічильник правила для ключа цього запиту. Напр. успішний вхід обнуляє невдалі спроби
   * для email+IP, щоб ліміт стримував перебір пароля, а не адміністратора, що часто входить.
   */
  forget(rule: RateLimitRule, req: Request): void {
    const k = rule.key(req);
    if (k) this.hits.delete(`${rule.name}:${k}`);
  }

  /**
   * Повертає одну (останню) спробу правила для ключа запиту: запит, що виявився законним (успішний вхід),
   * не з’їдає ліміт, а невдалі спроби лишаються в лічильнику.
   */
  refund(rule: RateLimitRule, req: Request): void {
    const k = rule.key(req);
    if (!k) return;
    const key = `${rule.name}:${k}`;
    const list = this.hits.get(key);
    list?.pop();
    if (list && !list.length) this.hits.delete(key);
  }

  /** Кількість ключів у пам’яті (для тестів). */
  size(): number {
    return this.hits.size;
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

    const keys: { key: string; windowMs: number }[] = [];
    for (const rule of rules) {
      const k = rule.key(req);
      if (!k) continue;
      const key = `${rule.name}:${k}`;
      if (this.store.count(key, rule.windowMs, now) >= rule.limit) throw ApiException.rateLimited();
      keys.push({ key, windowMs: rule.windowMs });
    }
    for (const { key, windowMs } of keys) this.store.record(key, now, windowMs);
    return true;
  }
}

@Global()
@Module({ providers: [RateLimitStore, RateLimitGuard], exports: [RateLimitStore, RateLimitGuard] })
export class RateLimitModule {}
