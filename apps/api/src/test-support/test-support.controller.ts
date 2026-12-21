import type { AuthResponse, TestMailList } from '@autohex/contracts';
import { Controller, Get, HttpCode, Module, Post, Res } from '@nestjs/common';
import type { Response } from 'express';
import {
  hashSessionToken,
  newSessionToken,
  SESSION_TTL_MS,
  setSessionCookie,
} from '../auth/session-cookie';
import { Clock } from '../clock/clock';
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
    private readonly clock: Clock,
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

/** Тестовий клієнт (роль CUSTOMER) без пароля. Вхід клієнтів з’явиться в M10. */
export const TEST_CUSTOMER = { email: 'customer@autohex.local', name: 'Олена Тестова' } as const;
@Module({ controllers: [TestSupportController] })
export class TestSupportModule {}
