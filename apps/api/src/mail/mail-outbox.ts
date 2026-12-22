import type { TestMail } from '@autohex/contracts';
import { Global, Injectable, Module } from '@nestjs/common';

/** Скільки останніх листів тримаємо в пам’яті, щоб mock не ріс безмежно. */
const MAX_ITEMS = 200;

/**
 * Скринька mock-пошти. MockMailSender (M6) кладе сюди листи; e2e читає їх
 * через GET /__test__/mail (лише NODE_ENV=test).
 */
@Injectable()
export class MailOutbox {
  private items: TestMail[] = [];

  add(mail: TestMail): void {
    this.items.push(mail);
    if (this.items.length > MAX_ITEMS) this.items = this.items.slice(-MAX_ITEMS);
  }

  list(): TestMail[] {
    return [...this.items];
  }

  clear(): void {
    this.items = [];
  }
}

@Global()
@Module({ providers: [MailOutbox], exports: [MailOutbox] })
export class MailOutboxModule {}
