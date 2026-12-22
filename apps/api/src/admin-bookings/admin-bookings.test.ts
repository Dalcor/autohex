import {
  adminBookingListSchema,
  adminBookingSchema,
  apiErrorSchema,
  SESSION_COOKIE,
  slotsResponseSchema,
  TEST_NOW_HEADER,
  type AdminBookingList,
  type BookingStatus,
} from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Client } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { makeApp } from '../../test/make-app';
import { acquireTestDb, type TestDb } from '../../test/test-db';
import { BookingEvents, type BookingStatusChangedEvent } from '../bookings/booking-events';
import { PrismaService } from '../prisma/prisma.service';
import { RateLimitStore } from '../rate-limit/rate-limit';
import { LOCAL_ADMIN } from '../seed/admin';
import { searchWhere } from './admin-bookings.service';

/** «Зараз» сценаріїв: середа 2027-01-13 09:10, Київ (docs/user-flows.md). */
const NOW = '2027-01-13T09:10:00+02:00';
const THU_10 = '2027-01-14T10:00:00+02:00';
const THU_1030 = '2027-01-14T10:30:00+02:00';

type Seed = {
  branch?: 'obolon' | 'pozniaky' | 'teremky';
  status?: BookingStatus;
  startsAt?: string;
  name?: string;
  phone?: string;
  createdAt?: Date;
};

/**
 * Заявки адмінки (M5) на справжньому PostgreSQL (міграції + сид, окрема база набору, D-107):
 * список з фільтрами й лічильниками, картка, переходи статусів, нотатка, перенесення часу.
 */
describe('M5 Адмінка: заявки (API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let db: TestDb | undefined;
  let cookie = '';
  const statusEvents: BookingStatusChangedEvent[] = [];

  beforeAll(async () => {
    db = await acquireTestDb('admin_bookings');
    process.env.DATABASE_URL = db.url;
    app = await makeApp({ testSupport: true });
    prisma = app.get(PrismaService);
    app.get(BookingEvents).onStatusChanged((e) => {
      statusEvents.push(e);
    });
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await db?.release();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe('TRUNCATE "Booking", "IdempotencyKey" RESTART IDENTITY CASCADE');
    await prisma.branch.updateMany({ data: { slotCapacity: 2 } });
    app.get(RateLimitStore).reset();
    statusEvents.length = 0;
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .set(TEST_NOW_HEADER, NOW)
      .send({ email: LOCAL_ADMIN.email, password: LOCAL_ADMIN.password });
    expect(res.status).toBe(200);
    const raw = res.headers['set-cookie'] as unknown;
    const set = (Array.isArray(raw) ? (raw as string[]) : []).find((c) =>
      c.startsWith(`${SESSION_COOKIE}=`),
    );
    cookie = set?.split(';')[0] ?? '';
  });

  const http = () => request(app.getHttpServer());
  const get = (path: string) => http().get(path).set(TEST_NOW_HEADER, NOW).set('cookie', cookie);
  const patch = (path: string, body: object) =>
    http().patch(path).set(TEST_NOW_HEADER, NOW).set('cookie', cookie).send(body);
  const list = async (query = ''): Promise<AdminBookingList> => {
    const res = await get(`/admin/bookings${query}`);
    expect(res.status).toBe(200);
    return adminBookingListSchema.parse(res.body);
  };

  let seq = 0;
  /** Заявка напряму в БД, без перевірок місткості. */
  const make = async (s: Seed = {}) => {
    seq += 1;
    const branch = await prisma.branch.findUniqueOrThrow({ where: { slug: s.branch ?? 'obolon' } });
    return prisma.booking.create({
      data: {
        publicToken: randomBytes(24).toString('base64url'),
        branchId: branch.id,
        startsAt: new Date(s.startsAt ?? THU_10),
        status: s.status ?? 'NEW',
        customerName: s.name ?? `Клієнт ${seq}`,
        customerPhone: s.phone ?? `+38050${String(seq).padStart(7, '0')}`,
        carMake: 'Skoda',
        carModel: 'Octavia',
        carYear: 2018,
        estimatedUah: 700,
        estimatedMin: 45,
        consentAt: new Date(NOW),
        // Без createdAt — now() бази: новіші — пізніші. Заявка з сайту (M3) бере «зараз» сервісу (D-091).
        createdAt: s.createdAt,
      },
    });
  };

  it('AC-M5-01 нова заявка з сайту — перша в списку: «Нова», номер, час візиту, філія, ім’я і телефон', async () => {
    await make({ branch: 'pozniaky', startsAt: '2027-01-15T12:00:00+02:00' });
    await make({ branch: 'teremky', status: 'CONFIRMED' });
    const created = await http()
      .post('/bookings')
      .set(TEST_NOW_HEADER, NOW)
      .send({
        branchSlug: 'obolon',
        serviceSlugs: ['brake-pads-front', 'oil-change'],
        startsAt: THU_10,
        customer: { name: 'Олена', phone: '067 123 45 67' },
        car: { make: 'Toyota', model: 'Corolla', year: '2016' },
        consent: true,
      });
    expect(created.status).toBe(201);

    const res = await list('?status=NEW');
    expect(res.total).toBe(2);
    expect(res.items[0]).toMatchObject({
      number: 'AH-3',
      status: 'NEW',
      startsAt: THU_10,
      branch: { slug: 'obolon', name: 'AutoHex Оболонь' },
      customerName: 'Олена',
      customerPhone: '+380671234567',
      car: 'Toyota Corolla 2016',
      servicesSummary: 'Заміна моторної оливи і масляного фільтра +1',
      estimatedUah: 1150,
      estimateFrom: true,
    });
    expect(res.items[1]?.estimateFrom).toBe(false);
    expect(res.counts).toEqual({ NEW: 2, CONFIRMED: 1, IN_PROGRESS: 0, DONE: 0, CANCELLED: 0 });
  });

  it('AC-M5-02 нова заявка збільшує лічильник «Нові» на 1 у наступній відповіді', async () => {
    await make();
    expect((await list('?status=NEW')).counts.NEW).toBe(1);
    await make();
    const after = await list('?status=NEW');
    expect(after.counts.NEW).toBe(2);
    expect(after.items).toHaveLength(2);
  });

  it('AC-M5-03 фільтр філії: лише заявки Позняків; лічильники теж за філією', async () => {
    await make({ branch: 'obolon' });
    await make({ branch: 'pozniaky' });
    await make({ branch: 'pozniaky', status: 'DONE' });
    await make({ branch: 'teremky' });
    const res = await list('?branch=pozniaky');
    expect(res.total).toBe(2);
    expect(res.items.every((i) => i.branch.slug === 'pozniaky')).toBe(true);
    expect(res.counts).toMatchObject({ NEW: 1, DONE: 1 });
  });

  it('AC-M5-04 пошук «4567» знаходить заявку з телефоном +380671234567; також за номером і ім’ям', async () => {
    await make({ name: 'Олена', phone: '+380671234567' });
    await make({ name: 'Ігор', phone: '+380501112233' });
    await make({ name: 'Оксана', phone: '+380931110000' });
    const byPhone = await list('?q=4567');
    expect(byPhone.items.map((i) => i.customerPhone)).toEqual(['+380671234567']);
    expect((await list('?q=067%20123%2045%2067')).total).toBe(1);
    expect((await list('?q=AH-2')).items.map((i) => i.customerName)).toEqual(['Ігор']);
    expect((await list('?q=2')).items.map((i) => i.number)).toEqual(['AH-2']);
    expect((await list('?q=%D0%BE%D0%BB%D0%B5%D0%BD')).items.map((i) => i.customerName)).toEqual([
      'Олена',
    ]);
    expect((await list('?q=%25%25')).total).toBe(0);
    // `_` і `%` — звичайні символи, не шаблони LIKE.
    expect((await list(`?q=${encodeURIComponent('Ол_на')}`)).total).toBe(0);
    expect((await list(`?q=${encodeURIComponent('О%а')}`)).total).toBe(0);
  });

  it('пошук: 3 цифри — лише номер, не телефон; дуже довге число не ламає запит', () => {
    expect(searchWhere('456')).toEqual({ OR: [{ number: 456 }] });
    expect(searchWhere('99999999999')).toEqual({
      OR: [{ customerPhone: { contains: '99999999999' } }],
    });
  });

  it('період візиту — дати в Києві включно; сортування за часом візиту', async () => {
    await make({ startsAt: '2027-01-14T08:00:00+02:00' });
    await make({ startsAt: '2027-01-15T18:30:00+02:00' });
    await make({ startsAt: '2027-01-16T08:00:00+02:00' });
    const res = await list('?dateFrom=2027-01-14&dateTo=2027-01-15&sort=startsAt');
    expect(res.items.map((i) => i.startsAt)).toEqual([
      '2027-01-14T08:00:00+02:00',
      '2027-01-15T18:30:00+02:00',
    ]);
    const bad = await get('/admin/bookings?dateFrom=2027-01-15&dateTo=2027-01-14');
    expect(bad.status).toBe(400);
    expect(apiErrorSchema.parse(bad.body).fields).toEqual({
      dateTo: 'Дата «по» має бути не раніше дати «з»',
    });
  });

  it('AC-M5-10 45 заявок → по 20 на сторінці, сторінка 3 — 5 заявок, фільтри діють на кожній сторінці', async () => {
    for (let i = 0; i < 45; i++) await make({ branch: i % 3 === 0 ? 'pozniaky' : 'obolon' });
    const p1 = await list('?status=NEW');
    expect([p1.total, p1.items.length, p1.pageSize]).toEqual([45, 20, 20]);
    expect(p1.items[0]?.number).toBe('AH-45');
    expect((await list('?status=NEW&page=3')).items).toHaveLength(5);
    const filtered = await list('?status=NEW&branch=pozniaky&page=1');
    expect(filtered.total).toBe(15);
    expect(filtered.items.every((i) => i.branch.slug === 'pozniaky')).toBe(true);
  });

  it('картка заявки: клієнт, авто, послуги з цінами, історія «Створено клієнтом»; невідомий id → 404', async () => {
    const b = await make({ name: 'Олена', phone: '+380671234567' });
    const res = await get(`/admin/bookings/${b.id}`);
    expect(res.status).toBe(200);
    const card = adminBookingSchema.parse(res.body);
    expect(card).toMatchObject({
      number: 'AH-1',
      status: 'NEW',
      customer: { name: 'Олена', phone: '+380671234567', email: null },
      car: { make: 'Skoda', model: 'Octavia', year: 2018, plate: null },
      branch: { slug: 'obolon', address: 'просп. Степана Бандери, 15' },
    });
    expect(card.history).toEqual([
      expect.objectContaining({ fromStatus: null, toStatus: 'NEW', author: null }),
    ]);
    const missing = await get('/admin/bookings/nope');
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({
      code: 'NOT_FOUND',
      message: 'Такої заявки немає. Перевірте посилання або відкрийте список заявок.',
    });
  });

  it('AC-M5-05 заявка з сайту: «Створена» і «Створено клієнтом» в історії — той самий «зараз», що й зміни статусу', async () => {
    const created = await http()
      .post('/bookings')
      .set(TEST_NOW_HEADER, NOW)
      .send({
        branchSlug: 'obolon',
        serviceSlugs: ['oil-change'],
        startsAt: THU_10,
        customer: { name: 'Олена', phone: '067 123 45 67' },
        car: { make: 'Toyota', model: 'Corolla' },
        consent: true,
      });
    expect(created.status).toBe(201);
    const [item] = (await list('?status=NEW')).items;
    expect(item?.createdAt).toBe(NOW);
    const res = await patch(`/admin/bookings/${item?.id ?? ''}/status`, { status: 'CONFIRMED' });
    const card = adminBookingSchema.parse(res.body);
    expect(card.createdAt).toBe(NOW);
    expect(card.history.map((h) => [h.toStatus, h.createdAt])).toEqual([
      ['NEW', NOW],
      ['CONFIRMED', NOW],
    ]);
  });

  it('AC-M5-05 «Підтвердити» → «Підтверджена», в історії — ім’я адміністратора і час; подія для сповіщень', async () => {
    const b = await make();
    const res = await patch(`/admin/bookings/${b.id}/status`, { status: 'CONFIRMED' });
    expect(res.status).toBe(200);
    const card = adminBookingSchema.parse(res.body);
    expect(card.status).toBe('CONFIRMED');
    expect(card.history[1]).toMatchObject({
      fromStatus: 'NEW',
      toStatus: 'CONFIRMED',
      author: 'Адміністратор',
      createdAt: NOW,
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(statusEvents).toEqual([
      expect.objectContaining({
        number: 'AH-1',
        fromStatus: 'NEW',
        toStatus: 'CONFIRMED',
        changedBy: expect.objectContaining({ name: 'Адміністратор' }),
      }),
    ]);
  });

  it('AC-M5-06 заявка «Виконана» → PATCH …/status 409 «Заявку зі статусом „Виконана“ не можна змінити»', async () => {
    const b = await make();
    for (const status of ['CONFIRMED', 'IN_PROGRESS', 'DONE']) {
      expect((await patch(`/admin/bookings/${b.id}/status`, { status })).status).toBe(200);
    }
    const res = await patch(`/admin/bookings/${b.id}/status`, { status: 'CANCELLED' });
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      code: 'CONFLICT',
      message: 'Заявку зі статусом „Виконана“ не можна змінити.',
    });
    const card = adminBookingSchema.parse((await get(`/admin/bookings/${b.id}`)).body);
    expect(card.status).toBe('DONE');
    expect(card.history.map((h) => h.toStatus)).toEqual([
      'NEW',
      'CONFIRMED',
      'IN_PROGRESS',
      'DONE',
    ]);
  });

  it('недозволений перехід (Нова → Виконана) і повтор того самого статусу → 409 з поясненням', async () => {
    const b = await make();
    const skip = await patch(`/admin/bookings/${b.id}/status`, { status: 'DONE' });
    expect(skip.status).toBe(409);
    expect(skip.body.message).toBe('Заявку зі статусом „Нова“ не можна перевести в „Виконана“.');
    await patch(`/admin/bookings/${b.id}/status`, { status: 'CONFIRMED' });
    const again = await patch(`/admin/bookings/${b.id}/status`, { status: 'CONFIRMED' });
    expect(again.status).toBe(409);
    expect(again.body.message).toBe('Заявка вже має статус „Підтверджена“. Оновіть сторінку.');
    const back = await patch(`/admin/bookings/${b.id}/status`, { status: 'NEW' });
    expect(back.status).toBe(409);
    expect(back.body.message).toBe(
      'Заявку зі статусом „Підтверджена“ не можна перевести в „Нова“.',
    );
  });

  it('дві одночасні зміни статусу — одна проходить, друга 409; в історії один запис', async () => {
    const b = await make();
    // Детермінована гонка (D-760): окреме з’єднання тримає рядок заявки `FOR UPDATE`, тож обидва PATCH
    // читають «Нова» і стають в чергу на UPDATE. Лише коли обидва чекають на блокування, відпускаємо —
    // інакше на повільному runner запити йдуть послідовно, а «Підтверджена → Скасована» дозволено.
    const holder = new Client({ connectionString: db?.url });
    const probe = new Client({ connectionString: db?.url });
    await holder.connect();
    await probe.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT id FROM "Booking" WHERE id = $1 FOR UPDATE', [b.id]);
      const pending = [
        patch(`/admin/bookings/${b.id}/status`, { status: 'CONFIRMED' }).then((r) => r),
        patch(`/admin/bookings/${b.id}/status`, { status: 'CANCELLED' }).then((r) => r),
      ] as const;
      const waiting = async () => {
        const { rows } = await probe.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'
              AND query ILIKE 'UPDATE%"Booking"%'`,
        );
        return rows[0]?.n ?? 0;
      };
      const deadline = Date.now() + 15_000;
      while ((await waiting()) < 2) {
        if (Date.now() > deadline) throw new Error('Обидва PATCH не дійшли до блокування рядка');
        await new Promise((r) => setTimeout(r, 20));
      }
      await holder.query('COMMIT');
      const [a, c] = await Promise.all(pending);
      expect([a.status, c.status].sort()).toEqual([200, 409]);
      const conflict = a.status === 409 ? a : c;
      expect(conflict.body.message).toBe(
        'Заявку щойно змінив інший адміністратор. Оновіть сторінку.',
      );
      expect(await prisma.bookingStatusChange.count({ where: { bookingId: b.id } })).toBe(1);
    } finally {
      await holder.query('ROLLBACK').catch(() => undefined);
      await holder.end();
      await probe.end();
    }
  }, 30_000);

  it('AC-M5-07 скасування з причиною звільняє слот для клієнтів (AC-M3-04 навпаки)', async () => {
    const first = await make({ startsAt: THU_10 });
    await make({ startsAt: THU_10 });
    const slot = async () => {
      const res = await http()
        .get('/branches/obolon/slots?from=2027-01-14&days=1')
        .set(TEST_NOW_HEADER, NOW);
      const day = slotsResponseSchema.parse(res.body).days[0];
      return day?.slots.find((s) => s.startsAt === THU_10)?.available;
    };
    expect(await slot()).toBe(false);
    const res = await patch(`/admin/bookings/${first.id}/status`, {
      status: 'CANCELLED',
      note: 'Клієнт передумав',
    });
    expect(res.status).toBe(200);
    const card = adminBookingSchema.parse(res.body);
    expect(card.status).toBe('CANCELLED');
    expect(card.history[1]).toMatchObject({ toStatus: 'CANCELLED', note: 'Клієнт передумав' });
    expect(await slot()).toBe(true);
  });

  it('AC-M5-08 нотатка зберігається PATCH /admin/bookings/:id; порожня → null; довга → 400', async () => {
    const b = await make();
    const res = await patch(`/admin/bookings/${b.id}`, {
      adminNote: 'Клієнт привезе свої колодки',
    });
    expect(res.status).toBe(200);
    expect(adminBookingSchema.parse(res.body).adminNote).toBe('Клієнт привезе свої колодки');
    expect((await patch(`/admin/bookings/${b.id}`, { adminNote: '' })).body.adminNote).toBeNull();
    const long = await patch(`/admin/bookings/${b.id}`, { adminNote: 'а'.repeat(1001) });
    expect(long.status).toBe(400);
    expect(long.body.fields).toEqual({ adminNote: 'Нотатка — до 1000 символів' });
  });

  it('перенесення часу перевіряє місткість як M3: повний слот → 409 з найближчими, вільний — переносить', async () => {
    const b = await make({ startsAt: THU_10 });
    await make({ startsAt: THU_1030 });
    await make({ startsAt: THU_1030 });
    const full = await patch(`/admin/bookings/${b.id}`, { startsAt: THU_1030 });
    expect(full.status).toBe(409);
    expect(full.body.message).toBe(
      'Цей час щойно зайняли. Оберіть інший — найближчі вільні: 11:00, 11:30.',
    );
    const offGrid = await patch(`/admin/bookings/${b.id}`, {
      startsAt: '2027-01-14T10:15:00+02:00',
    });
    expect(offGrid.status).toBe(409);
    expect(offGrid.body.fields.startsAt).toMatch(/^Цей час уже недоступний/);

    const moved = await patch(`/admin/bookings/${b.id}`, { startsAt: '2027-01-14T11:00:00+02:00' });
    expect(moved.status).toBe(200);
    expect(adminBookingSchema.parse(moved.body).startsAt).toBe('2027-01-14T11:00:00+02:00');

    // Скасовану заявку перенести не можна.
    await patch(`/admin/bookings/${b.id}/status`, { status: 'CANCELLED' });
    const final = await patch(`/admin/bookings/${b.id}`, { startsAt: THU_10 });
    expect(final.status).toBe(409);
    expect(final.body.message).toBe('Виконану чи скасовану заявку не можна перенести.');
  });

  it('без входу — 401, з сесією клієнта — 403 на всіх маршрутах заявок (AdminGuard M4)', async () => {
    const b = await make();
    const routes = (agent: (r: request.Test) => request.Test) => [
      agent(http().get('/admin/bookings')),
      agent(http().get(`/admin/bookings/${b.id}`)),
      agent(http().patch(`/admin/bookings/${b.id}/status`).send({ status: 'CONFIRMED' })),
      agent(http().patch(`/admin/bookings/${b.id}`).send({ adminNote: 'x' })),
    ];
    for (const res of await Promise.all(routes((r) => r))) expect(res.status).toBe(401);

    const session = await http().post('/__test__/customer-session');
    expect(session.status).toBe(201);
    const raw = session.headers['set-cookie'] as unknown;
    const customer = (Array.isArray(raw) ? (raw as string[]) : [])
      .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
      ?.split(';')[0];
    for (const res of await Promise.all(routes((r) => r.set('cookie', customer ?? ''))))
      expect(res.status).toBe(403);
    const card = await prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
    expect([card.status, card.adminNote]).toEqual(['NEW', null]);
  });
});
