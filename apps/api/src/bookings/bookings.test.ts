import {
  apiErrorSchema,
  createBookingResponseSchema,
  IDEMPOTENCY_KEY_HEADER,
  publicBookingSchema,
  slotsResponseSchema,
  TEST_NOW_HEADER,
  type CreateBookingInput,
} from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeApp } from '../../test/make-app';
import { acquireTestDb, type TestDb } from '../../test/test-db';
import { PrismaService } from '../prisma/prisma.service';
import { RateLimitStore } from '../rate-limit/rate-limit';
import { BookingEvents, type BookingCreatedEvent } from './booking-events';

/** «Зараз» сценаріїв: середа 2027-01-13 09:10, Київ (docs/user-flows.md). */
const NOW = '2027-01-13T09:10:00+02:00';
const THU_10 = '2027-01-14T10:00:00+02:00';

const body = (overrides: Partial<CreateBookingInput> = {}): CreateBookingInput => ({
  branchSlug: 'obolon',
  serviceSlugs: ['brake-pads-front', 'oil-change'],
  startsAt: THU_10,
  customer: { name: 'Олена', phone: '+380 67 123 45 67', email: '' },
  car: { make: 'Toyota', model: 'Corolla', year: '2016', plate: '' },
  comment: '',
  consent: true,
  ...overrides,
});

/**
 * POST /bookings, слоти і сторінка успіху на справжньому PostgreSQL (міграції + сид).
 * База — окрема для набору й робочої копії (test/test-db.ts, D-107).
 */
describe('Онлайн-запис (API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: TestDb | undefined;
  const events: BookingCreatedEvent[] = [];

  beforeAll(async () => {
    db = await acquireTestDb('bookings');
    process.env.DATABASE_URL = db.url;
    app = await makeApp({ testSupport: true });
    prisma = app.get(PrismaService);
    app.get(BookingEvents).onCreated((e) => {
      events.push(e);
    });
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await db?.release();
  });

  beforeEach(async () => {
    // RESTART IDENTITY: номер кожного тесту починається з AH-1, як у F-02.
    await prisma.$executeRawUnsafe('TRUNCATE "Booking", "IdempotencyKey" RESTART IDENTITY CASCADE');
    await prisma.branch.updateMany({ data: { slotCapacity: 2 } });
    app.get(RateLimitStore).reset();
    events.length = 0;
  });

  const http = () => request(app.getHttpServer());
  const post = (b: object, headers: Record<string, string> = {}) =>
    http().post('/bookings').set(TEST_NOW_HEADER, NOW).set(headers).send(b);
  const slots = async (query = '') => {
    const res = await http().get(`/branches/obolon/slots${query}`).set(TEST_NOW_HEADER, NOW);
    expect(res.status).toBe(200);
    return slotsResponseSchema.parse(res.body);
  };
  const fill = async (startsAt: string, count: number, status = 'NEW') => {
    const res = await http()
      .post('/__test__/bookings')
      .send({ branchSlug: 'obolon', startsAt: [startsAt], count, status });
    expect(res.status).toBe(201);
  };

  it('AC-M3-01 валідне тіло → 201 з номером AH-1, у БД заявка NEW зі знімком 2 послуг і сумою 1 150 ₴', async () => {
    const res = await post(body());
    expect(res.status).toBe(201);
    const created = createBookingResponseSchema.parse(res.body);
    expect(created).toMatchObject({
      number: 'AH-1',
      startsAt: THU_10,
      branch: { name: 'AutoHex Оболонь', address: 'просп. Степана Бандери, 15' },
    });
    expect(created.publicToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const saved = await prisma.booking.findUniqueOrThrow({
      where: { publicToken: created.publicToken },
      include: { services: true },
    });
    expect(saved).toMatchObject({
      status: 'NEW',
      customerName: 'Олена',
      customerPhone: '+380671234567',
      customerEmail: null,
      carMake: 'Toyota',
      carYear: 2016,
      carPlate: null,
      estimatedUah: 1150,
      estimatedMin: 75,
    });
    expect(saved.startsAt.toISOString()).toBe('2027-01-14T08:00:00.000Z');
    expect(saved.consentAt.toISOString()).toBe(new Date(NOW).toISOString());
    // createdAt — той самий «зараз» сервісу, що й consentAt та історія статусів (D-091).
    expect(saved.createdAt.toISOString()).toBe(new Date(NOW).toISOString());
    expect(
      saved.services.map((s) => [s.nameSnapshot, s.priceSnapshot, s.priceType]).sort(),
    ).toEqual([
      ['Заміна моторної оливи і масляного фільтра', 450, 'FROM'],
      ['Заміна передніх гальмівних колодок', 700, 'FIXED'],
    ]);
  });

  it('подія «заявку створено» отримує номер і email — точка розширення для листів M6', async () => {
    const res = await post(
      body({ customer: { name: 'Олена', phone: '0671234567', email: 'olena@gmail.com' } }),
    );
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 10));
    expect(events).toEqual([
      expect.objectContaining({ number: 'AH-1', customerEmail: 'olena@gmail.com' }),
    ]);
  });

  it('AC-M3-02 порожні поля → 400 VALIDATION_ERROR з текстами українською для кожного поля', async () => {
    const res = await post({
      ...body(),
      customer: { name: '', phone: '' },
      car: { make: '', model: '' },
      consent: false,
    });
    expect(res.status).toBe(400);
    const err = apiErrorSchema.parse(res.body);
    expect(err.fields).toEqual({
      'customer.name': 'Вкажіть ім’я',
      'customer.phone': 'Вкажіть номер телефону',
      'car.make': 'Вкажіть марку авто',
      'car.model': 'Вкажіть модель авто',
      consent: 'Потрібна ваша згода на обробку даних',
    });
    const badPhone = await post(body({ customer: { name: 'Олена', phone: '12345' } }));
    expect(badPhone.body.fields).toEqual({
      'customer.phone': 'Вкажіть номер у форматі +380 XX XXX XX XX',
    });
    expect(await prisma.booking.count()).toBe(0);
  });

  it('AC-M3-04 дві заявки NEW на чт 10:00 при місткості 2 → у слотах 10:00 недоступний; скасовані й виконані не займають місця', async () => {
    await fill(THU_10, 2);
    const thu = (await slots()).days.find((d) => d.date === '2027-01-14');
    expect(thu?.slots.find((s) => s.startsAt === THU_10)?.available).toBe(false);
    expect(thu?.slots.find((s) => s.startsAt === '2027-01-14T10:30:00+02:00')?.available).toBe(
      true,
    );

    await prisma.booking.updateMany({ data: { status: 'CANCELLED' } });
    await fill(THU_10, 1, 'DONE');
    const again = (await slots()).days.find((d) => d.date === '2027-01-14');
    expect(again?.slots.find((s) => s.startsAt === THU_10)?.available).toBe(true);
  });

  it('AC-M3-05 одне вільне місце і два одночасні запити → 201 і 409 «Цей час щойно зайняли…», у БД рівно 2 заявки', async () => {
    await fill(THU_10, 1);
    const [a, b] = await Promise.all([
      post(body({ customer: { name: 'Олена', phone: '+380671111111' } })),
      post(body({ customer: { name: 'Іван', phone: '+380672222222' } })),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    const conflict = a.status === 409 ? a : b;
    expect(conflict.body).toEqual({
      code: 'CONFLICT',
      message: 'Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:30, 11:00.',
      fields: {
        startsAt: 'Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:30, 11:00.',
      },
    });
    expect(await prisma.booking.count({ where: { startsAt: new Date(THU_10) } })).toBe(2);
  });

  it('AC-M3-05 п’ять одночасних запитів на слот з двома місцями — рівно 2 заявки', async () => {
    const phones = Array.from({ length: 5 }, (_, i) => `+38067000000${i}`);
    const results = await Promise.all(
      phones.map((phone) => post(body({ customer: { name: 'Клієнт', phone } }))),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await prisma.booking.count()).toBe(2);
  });

  it('AC-M3-07 о 09:10 найраніший доступний слот сьогодні — 11:30', async () => {
    const res = await slots();
    expect(res.days).toHaveLength(14);
    expect(res.days[0]?.date).toBe('2027-01-13');
    expect(res.days[0]?.slots.find((s) => s.available)?.startsAt).toBe('2027-01-13T11:30:00+02:00');
  });

  it('AC-M3-08 неділя в Оболоні — isWorkingDay=false без слотів; days і from з квері', async () => {
    const res = await slots('?from=2027-01-17&days=2');
    expect(res.days).toEqual([
      { date: '2027-01-17', isWorkingDay: false, slots: [] },
      expect.objectContaining({ date: '2027-01-18', isWorkingDay: true }),
    ]);
    const bad = await http().get('/branches/obolon/slots?days=40');
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_ERROR');
    const unknown = await http().get('/branches/unknown/slots');
    expect(unknown.status).toBe(404);
    expect(unknown.body.message).toBe('Такої філії немає');
  });

  it('час поза розкладом або раніше ніж за 2 год → 409 з найближчими вільними, заявка не створюється', async () => {
    const soon = await post(body({ startsAt: '2027-01-13T11:00:00+02:00' }));
    expect(soon.status).toBe(409);
    expect(soon.body.message).toBe(
      'Цей час уже недоступний. Оберіть інший — найближчі вільні: 11:30, 12:00.',
    );
    expect(soon.body.fields).toHaveProperty('startsAt');
    const sunday = await post(body({ startsAt: '2027-01-17T10:00:00+02:00' }));
    expect(sunday.status).toBe(409);
    expect(sunday.body.message).toBe(
      'Цей час уже недоступний. Оберіть інший — найближчі вільні: пн, 18 січня: 08:00, 08:30.',
    );
    expect(await prisma.booking.count()).toBe(0);
  });

  it('дубль: той самий телефон на той самий час у філії → 409 «Ви вже записані на цей час. Номер запису AH-1.»', async () => {
    expect((await post(body())).status).toBe(201);
    const dup = await post(body({ customer: { name: 'Олена', phone: '067 123 45 67' } }));
    expect(dup.status).toBe(409);
    expect(dup.body).toEqual({
      code: 'CONFLICT',
      message: 'Ви вже записані на цей час. Номер запису AH-1.',
    });
  });

  it('послуга, якої вже немає в прайсі → 400 з текстом про послуги', async () => {
    await prisma.service.update({ where: { slug: 'oil-change' }, data: { isActive: false } });
    try {
      const res = await post(body());
      expect(res.status).toBe(400);
      expect(res.body.fields).toEqual({
        serviceSlugs: 'Деяких послуг уже немає в прайсі. Оберіть послуги ще раз.',
      });
    } finally {
      await prisma.service.update({ where: { slug: 'oil-change' }, data: { isActive: true } });
    }
  });

  it('AC-M3-12 подвійне натискання: два запити з тим самим Idempotency-Key → одна заявка, однакова відповідь', async () => {
    const key = 'b3f1c7e2-4a5d-4e8f-9c1a-2d3e4f5a6b7c';
    const [a, b] = await Promise.all([
      post(body(), { [IDEMPOTENCY_KEY_HEADER]: key }),
      post(body(), { [IDEMPOTENCY_KEY_HEADER]: key }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body).toEqual(b.body);
    const later = await post(body(), { [IDEMPOTENCY_KEY_HEADER]: key });
    expect(later.body.number).toBe(a.body.number);
    expect(await prisma.booking.count()).toBe(1);
  });

  it('AC-M3-13 заповнений honeypot website → 201, але заявки в БД немає', async () => {
    const res = await post({ ...body(), website: 'https://spam.example' });
    expect(res.status).toBe(201);
    expect(createBookingResponseSchema.parse(res.body).number).toMatch(/^AH-\d+$/);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('AC-M3-14 4-й запит за годину з того самого телефону → 429 «Забагато спроб. Спробуйте пізніше.»', async () => {
    const times = ['10:00', '10:30', '11:00', '11:30'];
    const statuses: number[] = [];
    for (const [i, t] of times.entries()) {
      // Номер у різному записі — той самий ключ ліміту.
      const phone = i % 2 ? '0671234567' : '+380 67 123 45 67';
      const res = await post(
        body({ startsAt: `2027-01-14T${t}:00+02:00`, customer: { name: 'Олена', phone } }),
      );
      statuses.push(res.status);
      if (res.status === 429) {
        expect(res.body).toEqual({
          code: 'RATE_LIMITED',
          message: 'Забагато спроб. Спробуйте пізніше.',
        });
      }
    }
    expect(statuses).toEqual([201, 201, 201, 429]);
  });

  it('ліміт 5 на годину з IP: 6-й запит з різними телефонами → 429', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await post(
        body({ customer: { name: 'Клієнт', phone: `+38067555000${i}` }, startsAt: THU_10 }),
      );
      statuses.push(res.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it('AC-M3-15 GET /bookings/public/:token → дані заявки без телефону й email; невідомий токен → 404', async () => {
    const created = createBookingResponseSchema.parse(
      (
        await post(
          body({ customer: { name: 'Олена', phone: '0671234567', email: 'olena@gmail.com' } }),
        )
      ).body,
    );
    const res = await http().get(`/bookings/public/${created.publicToken}`);
    expect(res.status).toBe(200);
    const booking = publicBookingSchema.parse(res.body);
    expect(booking).toMatchObject({
      number: 'AH-1',
      status: 'NEW',
      startsAt: THU_10,
      branch: { slug: 'obolon', city: 'Київ', phone: '+380443341290' },
      estimatedUah: 1150,
      estimatedMin: 75,
    });
    expect(booking.services).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toMatch(/380671234567|olena@gmail/);

    const missing = await http().get('/bookings/public/nema-takoho');
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({
      code: 'NOT_FOUND',
      message: 'Такого запису немає. Перевірте посилання або запишіться ще раз.',
    });
  });

  it('AC-M3-16 calendar.ics: text/calendar з датою, часом і адресою філії', async () => {
    const { publicToken } = createBookingResponseSchema.parse((await post(body())).body);
    const res = await http().get(`/bookings/public/${publicToken}/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/calendar/);
    expect(res.headers['content-disposition']).toBe('attachment; filename="autohex-AH-1.ics"');
    const ics = res.text.replace(/\r\n /g, '');
    expect(ics).toContain('DTSTART:20270114T080000Z');
    expect(ics).toContain('DTEND:20270114T091500Z');
    expect(ics).toContain('LOCATION:просп. Степана Бандери\\, 15\\, Київ');
    expect(ics).toContain('SUMMARY:AutoHex Оболонь: запис AH-1');
  });
});
