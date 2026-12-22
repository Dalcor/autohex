import { branchListSchema, branchSchema, TEST_NOW_HEADER } from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeApp } from '../../test/make-app';
import type { PrismaService } from '../prisma/prisma.service';
import { branchSeeds } from '../seed/branches';

/** Рядки так, як їх повертає Prisma з `select` сервісу (активні філії сиду). */
const rows = branchSeeds.map((b, i) => ({
  id: `b${i + 1}`,
  slug: b.slug,
  name: b.name,
  city: 'Київ',
  address: b.address,
  phone: b.phone,
  lat: b.lat,
  lng: b.lng,
  hours: b.week.map((d, w) => ({
    weekday: w + 1,
    opensAt: d?.[0] ?? null,
    closesAt: d?.[1] ?? null,
  })),
}));

function fakePrisma() {
  return {
    branch: {
      findMany: vi.fn().mockResolvedValue(rows),
      findFirst: vi.fn(
        async ({ where }: { where: { slug: string } }) =>
          rows.find((r) => r.slug === where.slug) ?? null,
      ),
    },
  };
}

describe('GET /branches', () => {
  let app: INestApplication | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  async function start() {
    const prisma = fakePrisma();
    app = await makeApp({ testSupport: true, prisma: prisma as unknown as PrismaService });
    return { prisma, http: request(app.getHttpServer()) };
  }

  it('AC-M2-01 повертає 3 активні філії з адресою, телефоном, графіком і статусом, без email і місткості', async () => {
    const { prisma, http } = await start();
    const res = await http.get('/branches').set(TEST_NOW_HEADER, '2027-01-13T09:10:00+02:00');
    expect(res.status).toBe(200);
    const list = branchListSchema.parse(res.body);
    expect(list.map((b) => b.slug)).toEqual(['obolon', 'pozniaky', 'teremky']);
    expect(list[0]).toMatchObject({
      name: 'AutoHex Оболонь',
      address: 'просп. Степана Бандери, 15',
      phone: '+380443341290',
      isOpenNow: true,
      todayLabel: 'Відкрито до 19:00',
    });
    expect(list[0]?.hours).toHaveLength(7);
    expect(res.body[0]).not.toHaveProperty('email');
    expect(res.body[0]).not.toHaveProperty('slotCapacity');
    expect(prisma.branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { isActive: true } }),
    );
  });

  it('AC-M2-02 середа 19:30 у Києві: Оболонь — isOpenNow=false, «Зачинено, відкриється завтра о 08:00»', async () => {
    const { http } = await start();
    const res = await http.get('/branches').set(TEST_NOW_HEADER, '2027-01-13T19:30:00+02:00');
    const obolon = branchListSchema.parse(res.body).find((b) => b.slug === 'obolon');
    expect(obolon).toMatchObject({
      isOpenNow: false,
      todayLabel: 'Зачинено, відкриється завтра о 08:00',
    });
    // Позняки в цей час ще працюють до 20:00.
    expect(res.body[1]).toMatchObject({ isOpenNow: true, todayLabel: 'Відкрито до 20:00' });
  });

  it('GET /branches/:slug повертає одну філію', async () => {
    const { http } = await start();
    const res = await http
      .get('/branches/pozniaky')
      .set(TEST_NOW_HEADER, '2027-01-13T08:30:00+02:00');
    expect(res.status).toBe(200);
    expect(branchSchema.parse(res.body)).toMatchObject({
      slug: 'pozniaky',
      todayLabel: 'Зачинено, відкриється о 09:00',
    });
  });

  it('GET /branches/:slug шукає лише серед активних: вимкнена філія → 404 (D-202)', async () => {
    const { prisma, http } = await start();
    prisma.branch.findFirst.mockResolvedValueOnce(null);
    const res = await http.get('/branches/obolon');
    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Такої філії немає');
    expect(prisma.branch.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { slug: 'obolon', isActive: true } }),
    );
  });

  it('AC-M2-05 GET /branches/unknown → 404 NOT_FOUND «Такої філії немає»', async () => {
    const { http } = await start();
    const res = await http.get('/branches/unknown');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ code: 'NOT_FOUND', message: 'Такої філії немає' });
  });

  it('збій БД → 500 INTERNAL з людським текстом, без деталей', async () => {
    const prisma = fakePrisma();
    prisma.branch.findMany.mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:5432'));
    app = await makeApp({ testSupport: false, prisma: prisma as unknown as PrismaService });
    const res = await request(app.getHttpServer()).get('/branches');
    expect(res.status).toBe(500);
    expect(res.body).toEqual({
      code: 'INTERNAL',
      message: 'Щось пішло не так. Спробуйте ще раз за хвилину.',
    });
  });
});
