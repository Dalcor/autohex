import {
  TEST_NOW_HEADER,
  testNotificationListSchema,
  type CreateBookingInput,
} from '@autohex/contracts';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeApp } from '../../test/make-app';
import { acquireTestDb, type TestDb } from '../../test/test-db';
import { MailOutbox } from '../mail/mail-outbox';
import { MailSender } from '../mail/mail-sender';
import { MockMailSender } from '../mail/mock-mail-sender';
import { PrismaService } from '../prisma/prisma.service';
import { RateLimitStore } from '../rate-limit/rate-limit';
import { BookingEvents } from '../bookings/booking-events';
import { MAIL_RETRY_DELAYS, NotificationsService } from './notifications.service';

const NOW = '2027-01-13T09:10:00+02:00';
const THU_10 = '2027-01-14T10:00:00+02:00';

const body = (email = ''): CreateBookingInput => ({
  branchSlug: 'obolon',
  serviceSlugs: ['brake-pads-front', 'oil-change'],
  startsAt: THU_10,
  customer: { name: 'Олена', phone: '+380 67 123 45 67', email },
  car: { make: 'Toyota', model: 'Corolla', year: '2016', plate: '' },
  comment: '',
  consent: true,
});

/**
 * Листи про нову заявку на справжньому PostgreSQL: POST /bookings → подія → MockMailSender і NotificationLog.
 * Паузи повторів — 0 мс, щоб перевірити повтор без очікування 1/5/30 с.
 */
describe('Сповіщення про нову заявку (API)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let outbox: MailOutbox;
  let sender: MockMailSender;
  let db: TestDb | undefined;

  beforeAll(async () => {
    db = await acquireTestDb('notifications');
    process.env.DATABASE_URL = db.url;
    app = await makeApp({
      testSupport: true,
      overrides: [{ token: MAIL_RETRY_DELAYS, value: [0, 0, 0] }],
    });
    prisma = app.get(PrismaService);
    outbox = app.get(MailOutbox);
    const s = app.get(MailSender);
    if (!(s instanceof MockMailSender)) throw new Error('Очікувався MockMailSender');
    sender = s;
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await db?.release();
  });

  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "Booking", "IdempotencyKey", "NotificationLog" RESTART IDENTITY CASCADE',
    );
    app.get(RateLimitStore).reset();
    outbox.clear();
    sender.failNext(0);
  });

  const http = () => request(app.getHttpServer());
  const book = (email = '') => http().post('/bookings').set(TEST_NOW_HEADER, NOW).send(body(email));
  const log = async () => {
    const res = await http().get('/__test__/notifications');
    expect(res.status).toBe(200);
    return testNotificationListSchema.parse(res.body).items;
  };

  it('AC-M6-01 після створення заявки MockMailSender отримав лист на Branch.email з номером у темі', async () => {
    const send = vi.spyOn(sender, 'send');
    const res = await book();
    expect(res.status).toBe(201);
    await vi.waitFor(() => expect(outbox.list()).toHaveLength(1));
    const [mail] = outbox.list();
    expect(mail?.to).toBe('obolon@autohex.local');
    expect(mail?.subject).toBe('Нова заявка AH-1 · Оболонь · чт 14.01 10:00');
    const booking = await prisma.booking.findFirstOrThrow({ select: { id: true } });
    expect(mail?.text).toContain(`/admin/bookings/${booking.id}`);
    expect(mail?.html).toContain('Відкрити заявку');
    // Ключ ідемпотентності для Resend: шаблон + заявка (D-657).
    expect(send.mock.calls[0]?.[0].idempotencyKey).toBe(`booking-created-admin/${booking.id}`);
    send.mockRestore();
    await vi.waitFor(async () =>
      expect(await log()).toEqual([
        {
          channel: 'EMAIL',
          to: 'obolon@autohex.local',
          template: 'booking-created-admin',
          bookingNumber: 'AH-1',
          status: 'SENT',
        },
      ]),
    );
  });

  it('AC-M6-02 клієнт з email теж отримує лист; без email — лише філія', async () => {
    expect((await book('olena@gmail.com')).status).toBe(201);
    await vi.waitFor(() => expect(outbox.list()).toHaveLength(2));
    const toCustomer = outbox.list().find((m) => m.to === 'olena@gmail.com');
    expect(toCustomer?.subject).toBe('Ви записані в AutoHex на чт, 14 січня, 10:00');
    expect(toCustomer?.text).toContain('Маршрут: https://www.google.com/maps/dir/');
    await vi.waitFor(async () =>
      expect((await log()).map((r) => `${r.template} ${r.status}`).sort()).toEqual([
        'booking-created-admin SENT',
        'booking-created-customer SENT',
      ]),
    );

    outbox.clear();
    const second = await http()
      .post('/bookings')
      .set(TEST_NOW_HEADER, NOW)
      .send({ ...body(), customer: { name: 'Іван', phone: '+380 50 000 00 01', email: '' } });
    expect(second.status).toBe(201);
    await vi.waitFor(() => expect(outbox.list()).toHaveLength(1));
    // Дати слухачу завершитися: другого листа так і немає.
    await new Promise((r) => setTimeout(r, 200));
    expect(outbox.list().map((m) => m.to)).toEqual(['obolon@autohex.local']);
  });

  it('AC-M6-03 пошта падає — клієнт отримує 201 і номер, у NotificationLog — FAILED', async () => {
    sender.failNext(1_000);
    const res = await book();
    expect(res.status).toBe(201);
    expect(res.body.number).toBe('AH-1');
    await vi.waitFor(async () => {
      const rows = await log();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ template: 'booking-created-admin', status: 'FAILED' });
    });
    expect(await prisma.booking.count()).toBe(1);
    const row = await prisma.notificationLog.findFirstOrThrow();
    expect(row.error).toContain('збій надсилання');
    expect(outbox.list()).toEqual([]);
  });

  it('повтор: збій першої спроби, друга вдала — один рядок журналу зі статусом SENT', async () => {
    sender.failNext(1);
    expect((await book()).status).toBe(201);
    await vi.waitFor(() => expect(outbox.list()).toHaveLength(1));
    await vi.waitFor(async () => {
      const rows = await prisma.notificationLog.findMany();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ status: 'SENT', error: null });
    });
  });

  it('усього 4 спроби (перша + 3 повтори з паузами 1/5/30 с), далі лист лишається FAILED', async () => {
    const send = vi.spyOn(sender, 'send');
    sender.failNext(1_000);
    expect((await book()).status).toBe(201);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(4));
    await new Promise((r) => setTimeout(r, 100));
    expect(send).toHaveBeenCalledTimes(4);
    send.mockRestore();
  });

  it('cancelPending (POST /__test__/reset, зупинка API) скасовує заплановані повтори', async () => {
    // Окремий сервіс з паузою 60 с: без скасування проміс висів би хвилину.
    const failing = new MockMailSender(outbox);
    const send = vi.spyOn(failing, 'send');
    failing.failNext(10);
    const service = new NotificationsService(app.get(BookingEvents), prisma, failing, [60_000]);
    expect((await book()).status).toBe(201);
    const booking = await prisma.booking.findFirstOrThrow({ select: { id: true } });
    const run = service.onBookingCreated({
      bookingId: booking.id,
      number: 'AH-1',
      branchId: '',
      startsAt: new Date(THU_10),
      customerEmail: null,
    });
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    service.cancelPending();
    await run;
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('honeypot (бот) не викликає листів', async () => {
    const res = await http()
      .post('/bookings')
      .set(TEST_NOW_HEADER, NOW)
      .send({ ...body(), website: 'http://spam' });
    expect(res.status).toBe(201);
    await new Promise((r) => setTimeout(r, 200));
    expect(outbox.list()).toEqual([]);
  });

  it('POST /__test__/mail/fail перевіряє тіло; count: 0 вимикає збій', async () => {
    expect((await http().post('/__test__/mail/fail').send({ count: -1 })).status).toBe(400);
    expect((await http().post('/__test__/mail/fail').send({ count: 2 })).status).toBe(204);
    await expect(
      sender.send({ to: 'a@b.ua', subject: 's', text: 't', html: 'h' }),
    ).rejects.toThrow();
    sender.failNext(0);
    await sender.send({ to: 'a@b.ua', subject: 's', text: 't', html: 'h' });
    expect(outbox.list()).toHaveLength(1);
  });
});
