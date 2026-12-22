import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { config, proxy } from './proxy';

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3104${path}`, {
    headers: cookie ? { cookie } : undefined,
  });

describe('proxy: /admin/* без cookie → вхід', () => {
  it('AC-M4-03 /admin/bookings без cookie → 307 на /admin/login?next=%2Fadmin%2Fbookings', () => {
    const res = proxy(req('/admin/bookings'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(
      'http://localhost:3104/admin/login?next=%2Fadmin%2Fbookings',
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('зберігає параметри сторінки в next; /admin теж захищена', () => {
    expect(proxy(req('/admin/bookings?status=NEW')).headers.get('location')).toBe(
      'http://localhost:3104/admin/login?next=%2Fadmin%2Fbookings%3Fstatus%3DNEW',
    );
    expect(proxy(req('/admin')).headers.get('location')).toBe(
      'http://localhost:3104/admin/login?next=%2Fadmin',
    );
  });

  it('сторінка входу відкривається без cookie; з cookie — пропускає далі, без кешу (AC-M4-05)', () => {
    const login = proxy(req('/admin/login?next=%2Fadmin%2Fbookings'));
    expect(login.headers.get('location')).toBeNull();
    const withCookie = proxy(req('/admin/bookings', 'ah_session=abc'));
    expect(withCookie.headers.get('location')).toBeNull();
    expect(withCookie.headers.get('x-middleware-next')).toBe('1');
    expect(withCookie.headers.get('cache-control')).toBe('no-store');
    // Порожня cookie — як відсутня.
    expect(proxy(req('/admin/bookings', 'ah_session=')).status).toBe(307);
  });

  it('працює лише на /admin і /admin/*', () => {
    expect(config.matcher).toEqual(['/admin', '/admin/:path*']);
  });
});
