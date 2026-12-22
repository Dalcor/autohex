import { SESSION_COOKIE } from '@autohex/contracts';
import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_LOGIN_PATH, adminLoginUrl } from './lib/admin-auth';

/**
 * Proxy Next.js (колишній middleware): `/admin/*` без cookie сесії → `/admin/login?next=…` (docs/spec.md M4, AC-M4-03).
 * Тут лише наявність cookie — її справжність перевіряє API (`GET /auth/me`) в оболонці адмінки:
 * недійсну cookie API прибирає, і наступний перехід знову веде сюди.
 * Сторінки адмінки не кешуються (`no-store`), щоб «Назад» після виходу не показав їх з кешу (AC-M4-05).
 */
export function proxy(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === ADMIN_LOGIN_PATH || pathname.startsWith(`${ADMIN_LOGIN_PATH}/`);
  if (!isLogin && !request.cookies.get(SESSION_COOKIE)?.value) {
    const res = NextResponse.redirect(new URL(adminLoginUrl(`${pathname}${search}`), request.url));
    res.headers.set('Cache-Control', 'no-store');
    return res;
  }
  const res = NextResponse.next();
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
