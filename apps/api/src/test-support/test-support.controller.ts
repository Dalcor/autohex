import {
  formatBookingNumber,
  kyivIso,
  testBookingsSchema,
  testMailFailSchema,
  type AuthResponse,
  type TestBookingRow,
  type TestMailFail,
  type TestMailList,
  type TestNotificationList,
} from '@autohex/contracts';
import { Body, Controller, Get, HttpCode, Module, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import type { z } from 'zod';
import {
  hashSessionToken,
  newSessionToken,
  SESSION_TTL_MS,
  setSessionCookie,
} from '../auth/session-cookie';
import { Clock } from '../clock/clock';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ApiException } from '../common/api-exception';
import { MailOutbox } from '../mail/mail-outbox';
import { MailSender } from '../mail/mail-sender';
import { MockMailSender } from '../mail/mock-mail-sender';
import { NotificationsModule } from '../notifications/notifications.module';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { RateLimitStore } from '../rate-limit/rate-limit';
import { seed } from '../seed/seed';

/**
 * Службові ендпоінти для e2e. Модуль підключається лише при NODE_ENV=test
 * (AppModule.forRoot), у production цих маршрутів немає — 404.
 */
@Controller('__test__')
export class TestSupportController {
  constructor(
    private readonly outbox: MailOutbox,
    private readonly prisma: PrismaService,
    private readonly rateLimits: RateLimitStore,
    private readonly clock: Clock,
    private readonly mailSender: MailSender,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** Листи, «надіслані» mock-поштою, від найстаршого. */
  @Get('mail')
  mail(): TestMailList {
    return { items: this.outbox.list() };
  }

  /**
   * Наступні `count` листів mock-пошти не надсилаються (помилка) — перевірка AC-M6-03 у браузері.
   * Скидається через `count: 0` або POST /__test__/reset.
   */
  @Post('mail/fail')
  @HttpCode(204)
  failMail(@Body(new ZodValidationPipe(testMailFailSchema)) body: TestMailFail): void {
    if (!(this.mailSender instanceof MockMailSender)) {
      throw ApiException.conflict('Збій пошти можна імітувати лише з MAIL_PROVIDER=mock.');
    }
    this.mailSender.failNext(body.count);
  }

  /** Журнал листів M6 (NotificationLog), від найстаршого. */
  @Get('notifications')
  async notifications(): Promise<TestNotificationList> {
    const rows = await this.prisma.notificationLog.findMany({ orderBy: { createdAt: 'asc' } });
    const ids = rows.flatMap((r) => (r.bookingId ? [r.bookingId] : []));
    const bookings = await this.prisma.booking.findMany({
      where: { id: { in: ids } },
      select: { id: true, number: true },
    });
    const numbers = new Map(bookings.map((b) => [b.id, formatBookingNumber(b.number)]));
    return {
      items: rows.map((r) => ({
        channel: r.channel,
        to: r.to,
        template: r.template,
        bookingNumber: (r.bookingId && numbers.get(r.bookingId)) ?? null,
        status: r.status,
      })),
    };
  }

  /**
   * Чиста база + сід, порожня скринька і скинуті ліміти. Працює лише з базою, чия назва
   * закінчується на `_test`, щоб випадково не стерти dev-дані.
   */
  @Post('reset')
  @HttpCode(204)
  async reset(): Promise<void> {
    const [db] = await this.prisma.$queryRaw<{ name: string }[]>`SELECT current_database() AS name`;
    if (!db?.name.endsWith('_test')) {
      throw ApiException.forbidden(
        'Скидати можна лише тестову базу (назва закінчується на _test).',
      );
    }
    const tables = await this.prisma.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
    if (tables.length) {
      const list = tables.map((t) => `"${t.tablename.replace(/"/g, '""')}"`).join(', ');
      await this.prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
    }
    await seed(this.prisma);
    // Повтори листів попереднього сценарію не мають «доїхати» в скриньку наступного.
    this.notificationsService.cancelPending();
    this.outbox.clear();
    if (this.mailSender instanceof MockMailSender) this.mailSender.failNext(0);
    this.rateLimits.reset();
  }

  /** Заявки в БД (від найстаршої) — e2e перевіряє «у БД рівно одна заявка зі статусом NEW». */
  @Get('bookings')
  async listBookings(): Promise<{ items: TestBookingRow[] }> {
    const rows = await this.prisma.booking.findMany({
      orderBy: { number: 'asc' },
      select: {
        number: true,
        status: true,
        startsAt: true,
        customerName: true,
        customerPhone: true,
        customerEmail: true,
        comment: true,
        estimatedUah: true,
        branch: { select: { slug: true } },
        services: { select: { nameSnapshot: true } },
      },
    });
    return {
      items: rows.map((r) => ({
        number: r.number,
        status: r.status,
        startsAt: kyivIso(r.startsAt),
        branchSlug: r.branch.slug,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        customerEmail: r.customerEmail,
        comment: r.comment,
        estimatedUah: r.estimatedUah,
        services: r.services.map((s) => s.nameSnapshot),
      })),
    };
  }

  /**
   * Заявки напряму в БД, без лімітів і перевірок місткості — підготовка сценаріїв «слот зайнятий»,
   * «день повний» (F-04, F-06, F-12). Повертає кількість створених заявок.
   */
  @Post('bookings')
  @HttpCode(201)
  async bookings(
    @Body(new ZodValidationPipe(testBookingsSchema)) body: z.output<typeof testBookingsSchema>,
  ): Promise<{ created: number }> {
    const branch = await this.prisma.branch.findUniqueOrThrow({ where: { slug: body.branchSlug } });
    // Справжня послуга з прайсу: на скріншотах адмінки (M5) — реальні назви й суми, а не «0 ₴».
    const services = await this.prisma.service.findMany({
      where: { slug: { in: TEST_BOOKING_SERVICES } },
      select: {
        id: true,
        slug: true,
        name: true,
        priceUah: true,
        priceType: true,
        durationMin: true,
      },
    });
    let n = 0;
    for (const [i, iso] of body.startsAt.entries()) {
      for (let j = 0; j < body.count; j++) {
        const k = n++;
        const person = TEST_PEOPLE[k % TEST_PEOPLE.length] ?? TEST_PEOPLE[0];
        const service = services.find(
          (s) => s.slug === TEST_BOOKING_SERVICES[k % TEST_BOOKING_SERVICES.length],
        );
        await this.prisma.booking.create({
          data: {
            publicToken: randomBytes(24).toString('base64url'),
            branchId: branch.id,
            startsAt: new Date(iso),
            status: body.status,
            customerName: person.name,
            // Різні номери, щоб не спрацювала перевірка дубля.
            customerPhone: `+38050${String(i * 10 + j).padStart(7, '0')}`,
            carMake: person.make,
            carModel: person.model,
            carYear: person.year,
            estimatedUah: service?.priceUah ?? 0,
            estimatedMin: service?.durationMin ?? 30,
            consentAt: new Date(),
            ...(service && {
              services: {
                create: {
                  serviceId: service.id,
                  nameSnapshot: service.name,
                  priceSnapshot: service.priceUah,
                  priceType: service.priceType,
                },
              },
            }),
          },
        });
      }
    }
    const count = n;
    return { created: count };
  }

  /**
   * Сесія клієнта (роль CUSTOMER) у cookie ah_session — для перевірки 403 на /admin/* (F-15, AC-M4-04),
   * поки входу клієнтів (M10) немає.
   */
  @Post('customer-session')
  @HttpCode(201)
  async customerSession(@Res({ passthrough: true }) res: Response): Promise<AuthResponse> {
    const user = await this.prisma.user.upsert({
      where: { email: TEST_CUSTOMER.email },
      create: { ...TEST_CUSTOMER, role: 'CUSTOMER' },
      update: {},
    });
    const token = newSessionToken();
    await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: hashSessionToken(token),
        expiresAt: new Date(this.clock.now().getTime() + SESSION_TTL_MS),
      },
    });
    setSessionCookie(res, token);
    return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
  }
}

/** Послуги заявок `POST /__test__/bookings` (по колу). */
const TEST_BOOKING_SERVICES = [
  'suspension-diagnostics',
  'oil-change',
  'brake-pads-front',
  'wheel-alignment-3d',
];

/** Клієнти й авто заявок `POST /__test__/bookings` (по колу) — правдоподібні дані для скріншотів. */
const TEST_PEOPLE = [
  { name: 'Андрій', make: 'Skoda', model: 'Octavia', year: 2017 },
  { name: 'Марія', make: 'Renault', model: 'Megane', year: 2015 },
  { name: 'Сергій', make: 'Volkswagen', model: 'Passat', year: 2012 },
  { name: 'Ірина', make: 'Hyundai', model: 'Tucson', year: 2019 },
  { name: 'Дмитро', make: 'Toyota', model: 'Camry', year: 2014 },
  { name: 'Наталія', make: 'Kia', model: 'Sportage', year: 2020 },
] as const;

/** Тестовий клієнт (роль CUSTOMER) без пароля. Вхід клієнтів з’явиться в M10. */
export const TEST_CUSTOMER = { email: 'customer@autohex.local', name: 'Олена Тестова' } as const;

@Module({ imports: [NotificationsModule], controllers: [TestSupportController] })
export class TestSupportModule {}
