import {
  apiMessages,
  authMessages,
  SESSION_COOKIE,
  TEST_NOW_HEADER,
  type AuthUser,
} from '@autohex/contracts';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { FakePrisma } from '../../test/fake-prisma';
import { makeApp } from '../../test/make-app';
import { RateLimitStore } from '../rate-limit/rate-limit';
import { LOCAL_ADMIN, seedAdmin } from '../seed/admin';
import { CurrentAdmin } from './admin-guard';
import { hashSessionToken } from './session-cookie';

/** Захищений маршрут під /admin: M5 додасть справжні, тут — щоб перевірити AdminGuard з успіхом. */
@Controller('admin')
class AdminPingController {
  @Get('ping')
  ping(@CurrentAdmin() admin: AuthUser) {
    return { name: admin.name };
  }
}

const NOW = '2027-01-13T09:10:00+02:00';
const DAY = 24 * 60 * 60 * 1000;
const at = (ms: number) => new Date(new Date(NOW).getTime() + ms).toISOString();

/** Значення cookie ah_session з Set-Cookie відповіді ('' — cookie очищено), undefined — не ставилась. */
function sessionSetCookie(res: request.Response): string | undefined {
  const raw = res.headers['set-cookie'] as unknown;
  const list = Array.isArray(raw) ? (raw as string[]) : [];
  return list.find((c) => c.startsWith(`${SESSION_COOKIE}=`));
}
const tokenOf = (setCookie: string | undefined) =>
  decodeURIComponent(setCookie?.split(';')[0]?.split('=')[1] ?? '');

describe('M4 Вхід адміністратора — API', () => {
  let app: INestApplication;
  const db = new FakePrisma();
  const server = () => app.getHttpServer();

  const login = (
    email: string = LOCAL_ADMIN.email,
    password: string = LOCAL_ADMIN.password,
    opts: { ip?: string; now?: string; cookie?: string } = {},
  ) => {
    const req = request(server())
      .post('/auth/login')
      .set(TEST_NOW_HEADER, opts.now ?? NOW)
      .set('x-forwarded-for', opts.ip ?? '10.0.0.1');
    if (opts.cookie) req.set('cookie', opts.cookie);
    return req.send({ email, password });
  };
  const adminCookie = async () => {
    const res = await login();
    expect(res.status).toBe(200);
    return `${SESSION_COOKIE}=${tokenOf(sessionSetCookie(res))}`;
  };

  beforeAll(async () => {
    process.env.TRUST_PROXY_HOPS = '1';
    process.env.WEB_PORT = '3104';
    app = await makeApp({ testSupport: true, prisma: db, controllers: [AdminPingController] });
  });
  afterAll(async () => {
    delete process.env.TRUST_PROXY_HOPS;
    delete process.env.WEB_PORT;
    await app.close();
  });
  // Сід адміністратора і скинуті ліміти — той самий шлях, що й e2e (POST /__test__/reset).
  // Чиста «база» з адміністратором із сиду і скинуті ліміти (як після POST /__test__/reset; сід філій
  // і послуг M1/M2 фейку не потрібен).
  beforeEach(async () => {
    db.users.clear();
    db.sessions.clear();
    await seedAdmin(db);
    app.get(RateLimitStore).reset();
  });

  it('AC-M4-01 правильні email і пароль → 200 { user } і httpOnly-cookie ah_session на 7 днів', async () => {
    const res = await login('  Admin@AutoHex.local ');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: {
        id: expect.any(String),
        name: 'Адміністратор',
        email: LOCAL_ADMIN.email,
        role: 'ADMIN',
      },
    });
    const cookie = sessionSetCookie(res) ?? '';
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).toMatch(/Max-Age=604800/);
    // Secure — лише в production (локально сайт на http://localhost).
    expect(cookie).not.toMatch(/Secure/);

    const me = await request(server())
      .get('/auth/me')
      .set('cookie', cookie.split(';')[0] ?? '');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(LOCAL_ADMIN.email);
  });

  it('AC-M4-02 хибний пароль і неіснуючий email → однаковий 401 «Невірний email або пароль», без cookie', async () => {
    const wrong = await login(LOCAL_ADMIN.email, 'not-the-password');
    const unknown = await login('nobody@autohex.local', LOCAL_ADMIN.password);
    for (const res of [wrong, unknown]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual({ code: 'UNAUTHORIZED', message: authMessages.invalidCredentials });
      expect(sessionSetCookie(res)).toBeUndefined();
    }
    expect(db.sessions.size).toBe(0);
  });

  it('порожні поля → 400 VALIDATION_ERROR з текстами під полями', async () => {
    const res = await request(server()).post('/auth/login').send({ email: '', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.fields).toEqual({
      email: authMessages.emailRequired,
      password: authMessages.passwordRequired,
    });
  });

  it('AC-M4-04 /admin/* без cookie → 401 UNAUTHORIZED; з сесією CUSTOMER → 403; адміністратор проходить', async () => {
    const anon = await request(server()).get('/admin/bookings');
    expect(anon.status).toBe(401);
    expect(anon.body).toEqual({ code: 'UNAUTHORIZED', message: apiMessages.unauthorized });

    const customer = await request(server()).post('/__test__/customer-session');
    expect(customer.status).toBe(201);
    const customerCookie = (sessionSetCookie(customer) ?? '').split(';')[0] ?? '';
    const forbidden = await request(server()).get('/admin/bookings').set('cookie', customerCookie);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({ code: 'FORBIDDEN', message: apiMessages.forbidden });
    // Будь-який метод і будь-яка глибина шляху під /admin.
    const patch = await request(server())
      .patch('/admin/bookings/1/status')
      .set('cookie', customerCookie)
      .send({ status: 'DONE' });
    expect(patch.status).toBe(403);
    expect((await request(server()).get('/admin')).status).toBe(401);

    const cookie = await adminCookie();
    const ok = await request(server()).get('/admin/ping').set('cookie', cookie);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ name: 'Адміністратор' });
  });

  it('недійсна cookie (сесію видалено) → 401 і cookie очищено, щоб сайт не пускав з нею в /admin', async () => {
    const res = await request(server())
      .get('/auth/me')
      .set('cookie', `${SESSION_COOKIE}=forged-token`);
    expect(res.status).toBe(401);
    expect(sessionSetCookie(res)).toMatch(/^ah_session=;.*Expires=Thu, 01 Jan 1970/);
  });

  it('AC-M4-05 «Вийти»: 204, cookie очищено, сесію видалено; /auth/me і /admin/* знову 401', async () => {
    const cookie = await adminCookie();
    expect(db.sessions.size).toBe(1);
    const res = await request(server()).post('/auth/logout').set('cookie', cookie);
    expect(res.status).toBe(204);
    expect(sessionSetCookie(res)).toMatch(/^ah_session=;.*Expires=Thu, 01 Jan 1970/);
    expect(db.sessions.size).toBe(0);
    // Стара cookie (браузер «Назад» або копія) більше нічого не відкриває.
    expect((await request(server()).get('/auth/me').set('cookie', cookie)).status).toBe(401);
    expect((await request(server()).get('/admin/ping').set('cookie', cookie)).status).toBe(401);
    // Повторний вихід без сесії — теж 204.
    expect((await request(server()).post('/auth/logout')).status).toBe(204);
  });

  it('AC-M4-06 10 невдалих спроб за 15 хв → 11-та отримує «Забагато спроб. Спробуйте пізніше.»', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await login(LOCAL_ADMIN.email, `wrong-${i}`, { now: at(i * 60_000) });
      expect(res.status).toBe(401);
    }
    const eleventh = await login(LOCAL_ADMIN.email, LOCAL_ADMIN.password, { now: at(10 * 60_000) });
    expect(eleventh.status).toBe(429);
    expect(eleventh.body).toEqual({ code: 'RATE_LIMITED', message: apiMessages.rateLimited });
    // Ключ — email+IP: той самий email з іншого IP і інший email з цього IP не заблоковані.
    expect(
      (await login(undefined, undefined, { ip: '10.0.0.2', now: at(10 * 60_000) })).status,
    ).toBe(200);
    expect((await login('other@autohex.local', 'x', { now: at(10 * 60_000) })).status).toBe(401);
    // Ковзне вікно 15 хв: після першої спроби + 15 хв одна спроба звільняється.
    expect((await login(undefined, undefined, { now: at(15 * 60_000 + 1000) })).status).toBe(200);
  });

  it('успішний вхід обнуляє лічильник невдалих спроб для email+IP', async () => {
    for (let i = 0; i < 9; i++) await login(LOCAL_ADMIN.email, 'wrong');
    expect((await login()).status).toBe(200);
    for (let i = 0; i < 10; i++) expect((await login(LOCAL_ADMIN.email, 'wrong')).status).toBe(401);
    expect((await login(LOCAL_ADMIN.email, 'wrong')).status).toBe(429);
  });

  it('ліміт на IP: 50 невдалих спроб з різними email → 51-ша 429; успішні входи ліміт IP не з’їдають', async () => {
    for (let i = 0; i < 15; i++) expect((await login()).status).toBe(200);
    for (let i = 0; i < 50; i++) {
      expect((await login(`guess-${i}@autohex.local`, 'x')).status).toBe(401);
    }
    const blocked = await login('guess-x@autohex.local', 'x');
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toBe(apiMessages.rateLimited);
    // Ліміт IP закриває й правильний пароль з цього IP; інший IP працює.
    expect((await login()).status).toBe(429);
    expect((await login(undefined, undefined, { ip: '10.0.0.9' })).status).toBe(200);
  }, 30_000);

  it('AC-M4-07 у БД — scrypt-хеш пароля і SHA-256 токена, а не пароль і сирий токен', async () => {
    const res = await login();
    const token = tokenOf(sessionSetCookie(res));
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/); // 32 байти base64url

    const [user] = [...db.users.values()];
    expect(user?.passwordHash).not.toContain(LOCAL_ADMIN.password);
    expect(user?.passwordHash).toMatch(/^scrypt\$32768\$8\$1\$/);

    const [session] = [...db.sessions.values()];
    expect(session?.tokenHash).not.toBe(token);
    expect(JSON.stringify(session)).not.toContain(token);
    expect(session?.tokenHash).toBe(hashSessionToken(token));
    expect(session?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('сесія 7 днів, продовжується при активності; прострочена → 401 і видаляється', async () => {
    const cookie = await adminCookie();
    const [session] = [...db.sessions.values()];
    expect(session?.expiresAt.toISOString()).toBe(at(7 * DAY));

    // Через 3 дні активність продовжує сесію на 7 днів від «зараз» і оновлює cookie.
    const later = await request(server())
      .get('/auth/me')
      .set(TEST_NOW_HEADER, at(3 * DAY))
      .set('cookie', cookie);
    expect(later.status).toBe(200);
    expect(sessionSetCookie(later)).toMatch(/Max-Age=604800/);
    expect(session?.expiresAt.toISOString()).toBe(at(10 * DAY));

    // У межах доби після продовження — без запису в БД і без нової cookie.
    const soon = await request(server())
      .get('/auth/me')
      .set(TEST_NOW_HEADER, at(3 * DAY + 60_000))
      .set('cookie', cookie);
    expect(sessionSetCookie(soon)).toBeUndefined();

    const expired = await request(server())
      .get('/auth/me')
      .set(TEST_NOW_HEADER, at(10 * DAY + 1))
      .set('cookie', cookie);
    expect(expired.status).toBe(401);
    expect(db.sessions.size).toBe(0);
  });

  it('новий вхід у тому ж браузері замінює попередню сесію', async () => {
    const first = await adminCookie();
    const second = await login(undefined, undefined, { cookie: first });
    expect(second.status).toBe(200);
    expect(db.sessions.size).toBe(1);
    expect((await request(server()).get('/auth/me').set('cookie', first)).status).toBe(401);
  });

  it('змінювальний запит з чужого сайту (Origin, Sec-Fetch-Site) → 403; зі свого сайту — працює', async () => {
    const evil = await request(server())
      .post('/auth/login')
      .set('origin', 'https://evil.example')
      .send({ email: LOCAL_ADMIN.email, password: LOCAL_ADMIN.password });
    expect(evil.status).toBe(403);
    expect(evil.body).toEqual({ code: 'FORBIDDEN', message: authMessages.crossSite });

    const crossSite = await request(server())
      .post('/auth/logout')
      .set('sec-fetch-site', 'cross-site');
    expect(crossSite.status).toBe(403);

    // WEB_PORT=3104 з команди перемагає WEB_ORIGIN (D-041).
    const own = await request(server())
      .post('/auth/login')
      .set('origin', 'http://localhost:3104')
      .set('sec-fetch-site', 'same-origin')
      .send({ email: LOCAL_ADMIN.email, password: LOCAL_ADMIN.password });
    expect(own.status).toBe(200);
    // GET не змінює даних — Origin не перевіряється.
    expect(
      (await request(server()).get('/auth/me').set('origin', 'https://evil.example')).status,
    ).toBe(401);
  });
});
