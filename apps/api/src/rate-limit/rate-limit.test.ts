import { apiMessages, TEST_NOW_HEADER } from '@autohex/contracts';
import { Controller, type INestApplication, Post, UseGuards } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeApp } from '../../test/make-app';
import {
  byBodyPhone,
  byIp,
  phoneKey,
  RateLimit,
  RateLimitGuard,
  RateLimitStore,
} from './rate-limit';

const HOUR = 60 * 60 * 1000;

@Controller('limited')
class LimitedController {
  @Post()
  @UseGuards(RateLimitGuard)
  @RateLimit(
    { name: 'ip', limit: 5, windowMs: HOUR, key: byIp },
    { name: 'phone', limit: 3, windowMs: HOUR, key: byBodyPhone() },
  )
  create() {
    return { ok: true };
  }
}

describe('RateLimitGuard', () => {
  let app: INestApplication;
  const post = (phone: string, at: string, ip = '10.0.0.1') =>
    request(app.getHttpServer())
      .post('/limited')
      .set(TEST_NOW_HEADER, at)
      .set('x-forwarded-for', ip)
      .send({ phone });

  beforeAll(async () => {
    process.env.TRUST_PROXY_HOPS = '1';
    app = await makeApp({ testSupport: true, controllers: [LimitedController] });
  });
  afterAll(async () => {
    delete process.env.TRUST_PROXY_HOPS;
    await app.close();
  });

  it('3 запити на годину на телефон: четвертий → 429 RATE_LIMITED з людським текстом', async () => {
    app.get(RateLimitStore).reset();
    for (let i = 0; i < 3; i++) {
      expect((await post('+380 67 111 11 11', '2027-01-13T09:10:00+02:00')).status).toBe(201);
    }
    const res = await post('+380671111111', '2027-01-13T09:20:00+02:00');
    expect(res.status).toBe(429);
    expect(res.body).toEqual({ code: 'RATE_LIMITED', message: apiMessages.rateLimited });
    // Через годину від першого запиту ліміт звільняється (ковзне вікно за Clock).
    expect((await post('+380671111111', '2027-01-13T10:10:01+02:00')).status).toBe(201);
  });

  it('5 запитів на годину з IP незалежно від телефону; інший IP не блокується', async () => {
    app.get(RateLimitStore).reset();
    for (let i = 0; i < 5; i++) {
      expect((await post(`+38067000000${i}`, '2027-01-13T09:10:00+02:00')).status).toBe(201);
    }
    expect((await post('+380679999999', '2027-01-13T09:11:00+02:00')).status).toBe(429);
    expect((await post('+380679999999', '2027-01-13T09:11:00+02:00', '10.0.0.2')).status).toBe(201);
  });

  it('відхилені запити не рахуються: після вікна клієнт знову може відправити', async () => {
    app.get(RateLimitStore).reset();
    for (let i = 0; i < 3; i++) await post('+380672222222', '2027-01-13T09:00:00+02:00');
    for (let i = 0; i < 5; i++) {
      expect((await post('+380672222222', '2027-01-13T09:30:00+02:00', '10.0.0.3')).status).toBe(
        429,
      );
    }
    expect((await post('+380672222222', '2027-01-13T10:00:01+02:00', '10.0.0.3')).status).toBe(201);
  });

  it('номер у різних форматах — один ключ ліміту', async () => {
    app.get(RateLimitStore).reset();
    expect(phoneKey('+380 (67) 333-33-33')).toBe('380673333333');
    expect(phoneKey('0673333333')).toBe('380673333333');
    // Без коду країни (9 цифр) — той самий номер, що й схема запису (normalizeUaPhone).
    expect(phoneKey('67 333 33 33')).toBe('380673333333');
    await post('+380673333333', '2027-01-13T09:00:00+02:00', '10.0.1.1');
    await post('380673333333', '2027-01-13T09:00:00+02:00', '10.0.1.2');
    await post('067 333 33 33', '2027-01-13T09:00:00+02:00', '10.0.1.3');
    expect((await post('+380673333333', '2027-01-13T09:01:00+02:00', '10.0.1.4')).status).toBe(429);
  });
});

describe('RateLimitStore', () => {
  it('прибирає ключі без свіжих міток, щоб пам’ять не росла', () => {
    const store = new RateLimitStore();
    const t0 = Date.parse('2027-01-13T07:00:00Z');
    for (let i = 0; i < 100; i++) {
      store.count(`ip:${i}`, HOUR, t0);
      store.record(`ip:${i}`, t0);
    }
    expect(store.size()).toBe(100);
    store.sweep(t0 + HOUR + 1);
    expect(store.size()).toBe(0);
  });

  it('sweep без відомого вікна нічого не видаляє (ліміт не скидається мовчки)', () => {
    const store = new RateLimitStore();
    const t0 = Date.parse('2027-01-13T07:00:00Z');
    store.record('ip:1', t0);
    store.sweep(t0 + 1);
    expect(store.size()).toBe(1);
    store.record('ip:2', t0, HOUR);
    store.sweep(t0 + 1);
    expect(store.size()).toBe(2);
  });
});
