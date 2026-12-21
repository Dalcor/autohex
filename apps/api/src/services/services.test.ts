import { servicesResponseSchema, type ServicesResponse } from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { makeApp } from '../../test/make-app';
import { acquireTestDb, type TestDb } from '../../test/test-db';
import { PrismaService } from '../prisma/prisma.service';
import { serviceCatalog } from '../seed/services';

/**
 * GET /services на справжній PostgreSQL: міграції + сид (docs/spec.md, M1).
 * База — окрема для набору й робочої копії, під advisory lock (test/test-db.ts, D-107); e2e-базу не чіпає.
 */
describe('GET /services', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: TestDb | undefined;

  beforeAll(async () => {
    db = await acquireTestDb('services');
    process.env.DATABASE_URL = db.url;
    app = await makeApp({ testSupport: false });
    prisma = app.get(PrismaService);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await db?.release();
  });

  const get = async (): Promise<ServicesResponse> => {
    const res = await request(app.getHttpServer()).get('/services');
    expect(res.status).toBe(200);
    return servicesResponseSchema.parse(res.body);
  };

  it('AC-M1-01 сид: 8 категорій і 20 послуг у порядку сиду, з ціною і тривалістю', async () => {
    const body = await get();
    expect(body.categories.map((c) => c.name)).toEqual([
      'Діагностика',
      'ТО',
      'Гальма',
      'Ходова',
      'Шини',
      'Кондиціонер',
      'Електрика',
      'Кузов і фарбування',
    ]);
    const services = body.categories.flatMap((c) => c.services);
    expect(services).toHaveLength(20);
    expect(services.map((s) => s.slug)).toEqual(
      serviceCatalog.flatMap((c) => c.services.map((s) => s.slug)),
    );
    const bySlug = new Map(services.map((s) => [s.slug, s]));
    expect(bySlug.get('wheel-alignment-3d')).toMatchObject({
      name: 'Розвал-сходження 3D',
      priceType: 'FIXED',
      priceUah: 900,
      durationMin: 45,
    });
    expect(bySlug.get('oil-change')).toMatchObject({ priceType: 'FROM', priceUah: 450 });
    expect(bySlug.get('diagnostics-general')).toMatchObject({ priceUah: 0, durationMin: 20 });
    // Внутрішні поля не йдуть назовні.
    expect(Object.keys(services[0] ?? {}).sort()).toEqual(
      [
        'description',
        'durationMin',
        'id',
        'isPopular',
        'name',
        'priceType',
        'priceUah',
        'slug',
      ].sort(),
    );
  });

  it('AC-M1-02 послуга з isActive=false зникає з GET /services, а категорія без активних — цілком', async () => {
    await prisma.service.update({
      where: { slug: 'wheel-alignment-3d' },
      data: { isActive: false },
    });
    await prisma.service.update({
      where: { slug: 'battery-replacement' },
      data: { isActive: false },
    });
    try {
      const body = await get();
      const slugs = body.categories.flatMap((c) => c.services.map((s) => s.slug));
      expect(slugs).toHaveLength(18);
      expect(slugs).not.toContain('wheel-alignment-3d');
      expect(body.categories.find((c) => c.slug === 'suspension')?.services).toHaveLength(1);
      expect(body.categories.map((c) => c.slug)).not.toContain('electrical');
    } finally {
      await prisma.service.updateMany({
        where: { slug: { in: ['wheel-alignment-3d', 'battery-replacement'] } },
        data: { isActive: true },
      });
    }
  });

  it('порядок задає sortOrder, а не порядок створення', async () => {
    await prisma.service.update({ where: { slug: 'brake-fluid' }, data: { sortOrder: 1 } });
    try {
      const body = await get();
      const brakes = body.categories.find((c) => c.slug === 'brakes')?.services ?? [];
      expect(brakes[0]?.slug).toBe('brake-fluid');
    } finally {
      await prisma.service.update({ where: { slug: 'brake-fluid' }, data: { sortOrder: 30 } });
    }
  });

  it('AC-M1-05 популярних послуг 4–6, усі з ціною', async () => {
    const popular = (await get()).categories.flatMap((c) => c.services).filter((s) => s.isPopular);
    expect(popular.length).toBeGreaterThanOrEqual(4);
    expect(popular.length).toBeLessThanOrEqual(6);
    expect(popular.map((s) => s.slug)).toEqual(
      expect.arrayContaining(['brake-pads-front', 'oil-change', 'wheel-alignment-3d']),
    );
  });

  it('сід ідемпотентний: повторний запуск не дублює і не перезаписує змінену ціну', async () => {
    const { seed } = await import('../seed/seed');
    await prisma.service.update({ where: { slug: 'cabin-filter' }, data: { priceUah: 250 } });
    try {
      await seed(prisma);
      expect(await prisma.service.count()).toBe(20);
      expect(await prisma.serviceCategory.count()).toBe(8);
      const cabin = await prisma.service.findUnique({ where: { slug: 'cabin-filter' } });
      expect(cabin?.priceUah).toBe(250);
    } finally {
      await prisma.service.update({ where: { slug: 'cabin-filter' }, data: { priceUah: 200 } });
    }
  });

  it('БД недоступна → 500 у форматі ApiError з людським текстом, без деталей', async () => {
    const broken = await makeApp({
      testSupport: false,
      prisma: {
        serviceCategory: {
          findMany: () => Promise.reject(new Error('ECONNREFUSED 127.0.0.1:5432')),
        },
      } as unknown as Partial<PrismaService>,
    });
    try {
      const res = await request(broken.getHttpServer()).get('/services');
      expect(res.status).toBe(500);
      expect(res.body).toEqual({
        code: 'INTERNAL',
        message: 'Щось пішло не так. Спробуйте ще раз за хвилину.',
      });
    } finally {
      await broken.close();
    }
  });
});
