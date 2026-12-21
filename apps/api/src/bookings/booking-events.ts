import type { BookingStatus } from '@autohex/contracts';
import { Injectable, Logger } from '@nestjs/common';

/** Подія «заявку створено» (docs/spec.md, M6: `booking.created`). */
export type BookingCreatedEvent = {
  bookingId: string;
  /** «AH-1042». */
  number: string;
  branchId: string;
  startsAt: Date;
  customerEmail: string | null;
};

export type BookingCreatedHandler = (event: BookingCreatedEvent) => Promise<void> | void;

/**
 * Подія «статус заявки змінено» (M5): адміністратор підтвердив, узяв у роботу, завершив чи скасував.
 * Листи на неї у v1 не надсилаються; це точка розширення для сповіщень (M6/M11, D-503).
 */
export type BookingStatusChangedEvent = {
  bookingId: string;
  /** «AH-1042». */
  number: string;
  branchId: string;
  startsAt: Date;
  fromStatus: BookingStatus;
  toStatus: BookingStatus;
  /** Причина скасування чи інший коментар адміністратора. */
  note: string | null;
  /** Хто змінив: id і ім’я адміністратора. */
  changedBy: { id: string; name: string };
  customerEmail: string | null;
};

export type BookingStatusChangedHandler = (
  event: BookingStatusChangedEvent,
) => Promise<void> | void;

/**
 * Точка розширення для сповіщень (M6): слухачі підписуються в `onModuleInit` через `onCreated`.
 * Подія надсилається після коміту транзакції; слухач працює у фоні й не може зламати запис клієнта —
 * його помилка лише пишеться в лог (AC-M6-03).
 */
@Injectable()
export class BookingEvents {
  private readonly logger = new Logger('BookingEvents');
  private readonly handlers: BookingCreatedHandler[] = [];
  private readonly statusHandlers: BookingStatusChangedHandler[] = [];

  onCreated(handler: BookingCreatedHandler): void {
    this.handlers.push(handler);
  }

  /** Запускає слухачів і не чекає їх; повертає проміс для тестів. */
  emitCreated(event: BookingCreatedEvent): Promise<void> {
    return this.run('booking.created', event.number, this.handlers, event);
  }

  /** Слухач зміни статусу (M5): так само після коміту, помилка лише в лог. */
  onStatusChanged(handler: BookingStatusChangedHandler): void {
    this.statusHandlers.push(handler);
  }

  emitStatusChanged(event: BookingStatusChangedEvent): Promise<void> {
    return this.run('booking.status-changed', event.number, this.statusHandlers, event);
  }

  private run<E>(
    name: string,
    number: string,
    handlers: readonly ((event: E) => Promise<void> | void)[],
    event: E,
  ): Promise<void> {
    const runs = handlers.map((handler) =>
      Promise.resolve()
        .then(() => handler(event))
        .catch((e: unknown) =>
          this.logger.warn(
            `Слухач ${name} впав для ${number}: ${e instanceof Error ? e.message : String(e)}`,
          ),
        ),
    );
    return Promise.all(runs).then(() => undefined);
  }
}
