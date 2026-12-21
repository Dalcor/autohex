import { TEST_NOW_HEADER } from '@autohex/contracts';
import { Controller, Get, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { makeApp } from '../../test/make-app';
import { Clock } from './clock';

@Controller('now')
class NowController {
  constructor(private readonly clock: Clock) {}

  @Get()
  now() {
    return { now: this.clock.now().toISOString() };
  }
}

describe('Clock і заголовок x-test-now', () => {
  let app: INestApplication | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('у тестовому режимі «зараз» береться з x-test-now', async () => {
    app = await makeApp({ testSupport: true, controllers: [NowController] });
    const res = await request(app.getHttpServer())
      .get('/now')
      .set(TEST_NOW_HEADER, '2027-01-13T09:10:00+02:00');
    expect(res.body).toEqual({ now: '2027-01-13T07:10:00.000Z' });
  });

  it('у тестовому режимі невалідний x-test-now → 400 VALIDATION_ERROR', async () => {
    app = await makeApp({ testSupport: true, controllers: [NowController] });
    const res = await request(app.getHttpServer()).get('/now').set(TEST_NOW_HEADER, 'yesterday');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.fields).toHaveProperty(TEST_NOW_HEADER);
  });

  it('поза тестовим режимом заголовок ігнорується — реальний час', async () => {
    app = await makeApp({ testSupport: false, controllers: [NowController] });
    const before = Date.now();
    const res = await request(app.getHttpServer())
      .get('/now')
      .set(TEST_NOW_HEADER, '2027-01-13T09:10:00+02:00');
    const now = new Date(res.body.now).getTime();
    expect(now).toBeGreaterThanOrEqual(before - 1000);
    expect(now).toBeLessThanOrEqual(Date.now() + 1000);
  });
});
