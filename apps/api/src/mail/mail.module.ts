import { Global, Module } from '@nestjs/common';
import { Clock } from '../clock/clock';
import { resolveMailConfig } from './mail-config';
import { MailOutbox } from './mail-outbox';
import { MailSender } from './mail-sender';
import { MockMailSender } from './mock-mail-sender';
import { ResendMailSender } from './resend-mail-sender';

/**
 * `MailSender` для всього застосунку. Env читається під час створення модуля (після ConfigModule, що
 * підвантажує apps/api/.env), тож неправильна конфігурація зупиняє старт (AC-M6-04, D-607).
 */
@Global()
@Module({
  providers: [
    {
      provide: MailSender,
      inject: [MailOutbox, Clock],
      useFactory: (outbox: MailOutbox, clock: Clock): MailSender => {
        const config = resolveMailConfig(process.env);
        return config.provider === 'real'
          ? new ResendMailSender(config.apiKey, config.from)
          : new MockMailSender(outbox, () => clock.now());
      },
    },
  ],
  exports: [MailSender],
})
export class MailModule {}
