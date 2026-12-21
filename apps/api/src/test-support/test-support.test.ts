import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeApp } from '../../test/make-app';
import { MailOutbox } from '../mail/mail-outbox';
import type { PrismaService } from '../prisma/prisma.service';

// Сід пише в таблиці модулів; тут перевіряємо лише скидання, тому сід — заглушка.
vi.mock('../seed/seed', () => ({ seed: vi.fn().mockResolvedValue(undefined) }));

const mail = {
  to: 'admin@autohex.local',
  subject: 'Нова заявка AH-1042 · Оболонь · ср 13.01 12:30',
  text: 'Олена, +380671234567',
  sentAt: '2027-01-13T07:10:00.000Z',
};

/** Модель Prisma для сиду: будь-який метод (`upsert`, `create`…) повертає `{ id }`. */
const fakeModel = () => new Proxy({}, { get: () => vi.fn().mockResolvedValue({ id: 'fake-id' }) });

/**
 * Prisma тестової бази: службові `$`-методи — явні моки, а будь-яка модель (`prisma.service`,
 * `prisma.branch`…) — `fakeModel`, щоб сід після TRUNCATE працював, хоч які моделі сидять модулі.
 */
function fakePrisma(dbName: string, tables: string[] = []) {
  const queries = [{ name: dbName }];
  const base = {
    $queryRaw: vi
      .fn()
      .mockResolvedValueOnce(queries)
      .mockResolvedValueOnce(tables.map((tablename) => ({ tablename }))),
    $executeRawUnsafe: vi.fn().mockResolvedValue(0),
    $disconnect: vi.fn(),
    // Сід після скидання створює адміністратора (M4).
    user: { findUnique: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue({}) },
  } satisfies Partial<Record<keyof PrismaService, unknown>>;
  const models = new Map<PropertyKey, unknown>();
  return new Proxy(base, {
    get: (target, key) => {
      if (key in target || typeof key === 'symbol' || key === 'then') {
        return Reflect.get(target, key);
      }
      if (!models.has(key)) models.set(key, fakeModel());
      return models.get(key);
    },
  });
}

describe('Службові ендпоінти /__test__', () => {
  let app: INestApplication | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('GET /__test__/mail у тестовому режимі повертає листи mock-пошти', async () => {
    app = await makeApp({ testSupport: true });
    app.get(MailOutbox).add(mail);
    const res = await request(app.getHttpServer()).get('/__test__/mail');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [mail] });
  });

  it('поза NODE_ENV=test маршрутів /__test__ немає — 404', async () => {
    app = await makeApp({ testSupport: false });
    expect((await request(app.getHttpServer()).get('/__test__/mail')).status).toBe(404);
    expect((await request(app.getHttpServer()).post('/__test__/reset')).status).toBe(404);
  });

  it('POST /__test__/reset чистить таблиці тестової бази і скриньку', async () => {
    const prisma = fakePrisma('autohex_m0_test', ['Branch', 'Service']);
    app = await makeApp({ testSupport: true, prisma: prisma as unknown as PrismaService });
    app.get(MailOutbox).add(mail);
    const res = await request(app.getHttpServer()).post('/__test__/reset');
    expect(res.status).toBe(204);
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'TRUNCATE TABLE "Branch", "Service" RESTART IDENTITY CASCADE',
    );
    expect(app.get(MailOutbox).list()).toEqual([]);
  });

  it('POST /__test__/reset відмовляє, якщо база не тестова', async () => {
    const prisma = fakePrisma('autohex');
    app = await makeApp({ testSupport: true, prisma: prisma as unknown as PrismaService });
    const res = await request(app.getHttpServer()).post('/__test__/reset');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');
    expect(prisma.$executeRawUnsafe).not.toHaveBeenCalled();
  });
});
