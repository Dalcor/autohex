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
 * Точка розширення для сповіщень (M6): слухачі підписуються в `onModuleInit` через `onCreated`.
 * Подія надсилається після коміту транзакції; слухач працює у фоні й не може зламати запис клієнта —
 * його помилка лише пишеться в лог (AC-M6-03).
 */
@Injectable()
export class BookingEvents {
  private readonly logger = new Logger('BookingEvents');
  private readonly handlers: BookingCreatedHandler[] = [];

  onCreated(handler: BookingCreatedHandler): void {
    this.handlers.push(handler);
  }

  /** Запускає слухачів і не чекає їх; повертає проміс для тестів. */
  emitCreated(event: BookingCreatedEvent): Promise<void> {
    const runs = this.handlers.map((handler) =>
      Promise.resolve()
        .then(() => handler(event))
        .catch((e: unknown) =>
          this.logger.warn(
            `Слухач booking.created впав для ${event.number}: ${e instanceof Error ? e.message : String(e)}`,
          ),
        ),
    );
    return Promise.all(runs).then(() => undefined);
  }
}
