import { apiMessages, authMessages } from '@autohex/contracts';
import { ADMIN, expect, test } from '../fixtures';

/**
 * F-15. Неавторизований доступ до API адмінки (M4, без браузера). Запити йдуть через rewrite сайту
 * (`/api/*`), як із браузера. Сесію клієнта (M10 ще немає) видає службовий POST /__test__/customer-session.
 */
test.describe('F-15 Неавторизований доступ до API адмінки', () => {
  test.beforeEach(async ({ resetDb }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'перевірка API без браузера — один раз');
    await resetDb();
  });

  test('F-15 AC-M4-04 GET /api/admin/bookings без cookie → 401 UNAUTHORIZED; з сесією клієнта → 403', async ({
    playwright,
    baseURL,
  }) => {
    const anon = await playwright.request.newContext({ baseURL });
    const res = await anon.get('/api/admin/bookings');
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ code: 'UNAUTHORIZED', message: apiMessages.unauthorized });

    const customer = await playwright.request.newContext({ baseURL });
    expect((await customer.post('/api/__test__/customer-session')).status()).toBe(201);
    const forbidden = await customer.get('/api/admin/bookings');
    expect(forbidden.status()).toBe(403);
    expect(await forbidden.json()).toEqual({ code: 'FORBIDDEN', message: apiMessages.forbidden });

    const admin = await playwright.request.newContext({ baseURL });
    expect(
      (
        await admin.post('/api/auth/login', {
          data: { email: ADMIN.email, password: ADMIN.password },
        })
      ).status(),
    ).toBe(200);
    // Адміністратора AdminGuard пропускає; самого списку заявок до M5 немає.
    expect((await admin.get('/api/admin/bookings')).status()).not.toBe(401);
    expect((await admin.get('/api/admin/bookings')).status()).not.toBe(403);
    await Promise.all([anon.dispose(), customer.dispose(), admin.dispose()]);
  });

  test('F-15 вхід і вихід з чужого сайту (Origin) → 403; зі свого origin — працює', async ({
    playwright,
    baseURL,
  }) => {
    const ctx = await playwright.request.newContext({ baseURL });
    const data = { email: ADMIN.email, password: ADMIN.password };
    const evil = await ctx.post('/api/auth/login', {
      data,
      headers: { origin: 'https://evil.example' },
    });
    expect(evil.status()).toBe(403);
    expect(await evil.json()).toEqual({ code: 'FORBIDDEN', message: authMessages.crossSite });

    // Origin сайту доходить до API через rewrite без змін і збігається з WEB_PORT (D-041).
    const own = await ctx.post('/api/auth/login', { data, headers: { origin: baseURL ?? '' } });
    expect(own.status()).toBe(200);
    const me = await ctx.get('/api/auth/me');
    expect((await me.json()).user.role).toBe('ADMIN');

    const logout = await ctx.post('/api/auth/logout', { headers: { origin: baseURL ?? '' } });
    expect(logout.status()).toBe(204);
    expect((await ctx.get('/api/auth/me')).status()).toBe(401);
    await ctx.dispose();
  });
});
