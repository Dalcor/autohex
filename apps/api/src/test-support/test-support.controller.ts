import type { TestMailList } from '@autohex/contracts';
import { Controller, Get, HttpCode, Module, Post } from '@nestjs/common';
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
}

@Module({ controllers: [TestSupportController] })
export class TestSupportModule {}
