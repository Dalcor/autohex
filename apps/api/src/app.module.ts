import { DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AdminBookingsModule } from './admin-bookings/admin-bookings.module';
import { BookingsModule } from './bookings/bookings.module';
import { BranchesModule } from './branches/branches.module';
import { AuthModule } from './auth/auth.module';
import { ClockModule } from './clock/clock';
import { HealthModule } from './health/health.module';
import { MailModule } from './mail/mail.module';
import { MailOutboxModule } from './mail/mail-outbox';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { RateLimitModule } from './rate-limit/rate-limit';
import { ServicesModule } from './services/services.module';
import { TestSupportModule } from './test-support/test-support.controller';

export type AppOptions = {
  /** Службові маршрути /__test__/* і заголовок x-test-now. Лише NODE_ENV=test. */
  testSupport: boolean;
};

/**
 * Кореневий модуль. Модулі фіч (M1 services, M2 branches, …) додаються в `imports`.
 * Спільне (Prisma, Clock, RateLimit, MailOutbox, MailSender) — глобальні модулі, імпортувати їх у фічах не треба.
 */
@Module({})
export class AppModule {
  static forRoot(options: AppOptions): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        PrismaModule,
        ClockModule,
        RateLimitModule,
        MailOutboxModule,
        MailModule,
        HealthModule,
        ServicesModule,
        BranchesModule,
        BookingsModule,
        AuthModule,
        AdminBookingsModule,
        NotificationsModule,
        ...(options.testSupport ? [TestSupportModule] : []),
      ],
    };
  }
}
