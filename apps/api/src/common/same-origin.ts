import { authMessages } from '@autohex/contracts';
import type { NextFunction, Request, Response } from 'express';
import { ApiException } from './api-exception';
import { toApiError } from './to-api-error';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Чи прийшов змінювальний запит з чужого сайту (CSRF). Браузер завжди додає `Origin` до POST/PATCH/DELETE
 * з fetch і форм; він має збігатися з origin сайту (`resolveWebOrigin`, D-041). `Sec-Fetch-Site: cross-site` —
 * друга ознака. Запити без цих заголовків (curl, сервер-сервер, тести) не з браузера — CSRF для них неможливий.
 * Разом із SameSite=Lax у cookie сесії це закриває підробку запитів до /auth/* і /admin/* (D-403).
 */
export function isCrossSiteRequest(req: Request, allowedOrigin: string): boolean {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return false;
  if (req.header('sec-fetch-site') === 'cross-site') return true;
  const origin = req.header('origin');
  if (origin === undefined) return false;
  return origin.replace(/\/+$/, '') !== allowedOrigin.replace(/\/+$/, '');
}

/** Middleware для configureApp: чужий origin → 403 FORBIDDEN людським текстом. */
export function sameOriginOnly(allowedOrigin: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!isCrossSiteRequest(req, allowedOrigin)) return next();
    const { status, body } = toApiError(ApiException.forbidden(authMessages.crossSite));
    res.status(status).json(body);
  };
}
