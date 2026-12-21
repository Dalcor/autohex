import { Global, Injectable, Module } from '@nestjs/common';
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * «Зараз» для поточного запиту, якщо його зафіксував тест заголовком `x-test-now`.
 * Заповнюється лише middleware з configureApp при NODE_ENV=test.
 */
export const testNowStorage = new AsyncLocalStorage<Date>();

/**
 * Єдине джерело поточного часу для бізнес-логіки (слоти, rate limit, «відкрито зараз»).
 * Не викликай `new Date()` у сервісах напряму — тести не зможуть зафіксувати час.
 */
@Injectable()
export class Clock {
  now(): Date {
    const fixed = testNowStorage.getStore();
    return fixed ? new Date(fixed.getTime()) : new Date();
  }
}

@Global()
@Module({ providers: [Clock], exports: [Clock] })
export class ClockModule {}
