import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import {
  DEFAULT_RETRY_DELAYS_MS,
  MAIL_RETRY_DELAYS,
  NotificationsService,
} from './notifications.service';

/** M6 «Сповіщення»: листи про нову заявку. `MailSender` — з глобального MailModule. */
@Module({
  imports: [BookingsModule],
  providers: [
    NotificationsService,
    { provide: MAIL_RETRY_DELAYS, useValue: DEFAULT_RETRY_DELAYS_MS },
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
