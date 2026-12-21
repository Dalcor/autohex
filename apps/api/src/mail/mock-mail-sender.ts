import { Logger } from '@nestjs/common';
import type { MailOutbox } from './mail-outbox';
import { MailSender, type MailMessage } from './mail-sender';

/**
 * Пошта для розробки й тестів: лист лягає в `MailOutbox` (видно через GET /__test__/mail) і в лог.
 * `failNext(n)` — наступні n надсилань кидають помилку (POST /__test__/mail/fail, AC-M6-03).
 */
export class MockMailSender extends MailSender {
  private readonly logger = new Logger('MockMailSender');
  private failures = 0;

  constructor(
    private readonly outbox: MailOutbox,
    private readonly now: () => Date = () => new Date(),
  ) {
    super();
  }

  failNext(count: number): void {
    this.failures = count;
  }

  async send(message: MailMessage): Promise<void> {
    if (this.failures > 0) {
      this.failures -= 1;
      throw new Error('MockMailSender: збій надсилання (тестовий режим)');
    }
    this.outbox.add({ ...message, sentAt: this.now().toISOString() });
    this.logger.log(`Лист «${message.subject}» → ${message.to}`);
    return Promise.resolve();
  }
}
