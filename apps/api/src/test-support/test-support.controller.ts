import { testBookingsSchema, type TestMailList } from '@autohex/contracts';
import { Body, Controller, Get, HttpCode, Module, Post } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import type { z } from 'zod';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ApiException } from '../common/api-exception';
import { MailOutbox } from '../mail/mail-outbox';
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
  ) {}

  /** Листи, «надіслані» mock-поштою, від найстаршого. */
  @Get('mail')
  mail(): TestMailList {
    return { items: this.outbox.list() };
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
    this.outbox.clear();
    this.rateLimits.reset();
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
    const data = body.startsAt.flatMap((iso, i) =>
      Array.from({ length: body.count }, (_, j) => ({
        publicToken: randomBytes(24).toString('base64url'),
        branchId: branch.id,
        startsAt: new Date(iso),
        status: body.status,
        customerName: 'Тестовий клієнт',
        // Різні номери, щоб не спрацювала перевірка дубля.
        customerPhone: `+38050${String(i * 10 + j).padStart(7, '0')}`,
        carMake: 'Skoda',
        carModel: 'Octavia',
        estimatedUah: 0,
        estimatedMin: 30,
        consentAt: new Date(),
      })),
    );
    const { count } = await this.prisma.booking.createMany({ data });
    return { created: count };
  }
}

@Module({ controllers: [TestSupportController] })
export class TestSupportModule {}
