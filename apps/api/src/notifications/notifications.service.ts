import {
  formatBookingNumber,
  NOTIFICATION_TEMPLATES,
  type NotificationTemplate,
} from '@autohex/contracts';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { BookingEvents, type BookingCreatedEvent } from '../bookings/booking-events';
import { resolveWebOrigin } from '../configure-app';
import { MailSender, type MailMessage } from '../mail/mail-sender';
import { maskEmails } from '../mail/mask-emails';
import { PrismaService } from '../prisma/prisma.service';
import { bookingCreatedAdmin, bookingCreatedCustomer, type BookingMail } from './templates';

/** Паузи між повторами (docs/spec.md, M6: «3 спроби з паузою 1/5/30 с»), D-650. */
export const MAIL_RETRY_DELAYS = Symbol('MAIL_RETRY_DELAYS');
export const DEFAULT_RETRY_DELAYS_MS = [1_000, 5_000, 30_000] as const;

/**
 * Листи про нову заявку (docs/spec.md, M6). Слухає `BookingEvents.onCreated` (D-314) і надсилає через `MailSender`
 * лист філії та, якщо клієнт вказав email, — клієнту. Кожен лист — один рядок `NotificationLog`:
 * після першої спроби `SENT` або `FAILED`; вдалий повтор змінює `FAILED` на `SENT` (D-651).
 * Збій пошти не доходить до клієнта: заявка вже збережена, у лог — warn (AC-M6-03).
 */
@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('Notifications');
  /** Скасовує заплановані повтори: зупинка API або POST /__test__/reset. */
  private cancel = new AbortController();

  constructor(
    private readonly events: BookingEvents,
    private readonly prisma: PrismaService,
    private readonly mail: MailSender,
    @Inject(MAIL_RETRY_DELAYS) private readonly retryDelaysMs: readonly number[],
  ) {}

  onModuleInit(): void {
    this.events.onCreated((event) => this.onBookingCreated(event));
  }

  onModuleDestroy(): void {
    this.cancelPending();
  }

  /** Скасовує всі заплановані повтори (листи, що вже надсилаються, не зупиняє). */
  cancelPending(): void {
    this.cancel.abort();
    this.cancel = new AbortController();
  }

  async onBookingCreated(event: BookingCreatedEvent): Promise<void> {
    const booking = await this.load(event.bookingId);
    if (!booking) return;
    const origin = resolveWebOrigin();
    const letters: [MailMessage | null, NotificationTemplate][] = [
      [bookingCreatedAdmin(booking, origin), NOTIFICATION_TEMPLATES.bookingCreatedAdmin],
      [bookingCreatedCustomer(booking, origin), NOTIFICATION_TEMPLATES.bookingCreatedCustomer],
    ];
    // Паралельно: повтори листа філії не затримують лист клієнту.
    await Promise.all(
      letters.flatMap(([message, template]) =>
        message
          ? [
              this.deliver(
                { ...message, idempotencyKey: `${template}/${booking.id}` },
                template,
                booking.id,
              ),
            ]
          : [],
      ),
    );
  }

  /** Надсилає лист з повторами і веде його рядок у NotificationLog. Ніколи не кидає. */
  private async deliver(
    message: MailMessage,
    template: NotificationTemplate,
    bookingId: string,
  ): Promise<void> {
    const signal = this.cancel.signal;
    let logId: string | null = null;
    for (let attempt = 0; ; attempt += 1) {
      const error = await this.mail.send(message).then(
        () => null,
        (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 1000),
      );
      if (error === null) {
        await this.record(logId, { template, to: message.to, bookingId, status: 'SENT' });
        return;
      }
      logId = await this.record(logId, {
        template,
        to: message.to,
        bookingId,
        status: 'FAILED',
        error,
      });
      const delay = this.retryDelaysMs[attempt];
      const what = `Лист ${template} (${message.subject}) не надіслано`;
      const reason = maskEmails(error);
      if (delay === undefined || signal.aborted) {
        this.logger.warn(`${what} після ${attempt + 1} спроб: ${reason}`);
        return;
      }
      this.logger.warn(`${what}, повтор через ${delay / 1000} с: ${reason}`);
      if (!(await this.pause(delay, signal))) return;
    }
  }

  /** Створює рядок журналу або оновлює наявний; повертає його id. Помилка БД лише логується. */
  private async record(
    id: string | null,
    row: {
      template: NotificationTemplate;
      to: string;
      bookingId: string;
      status: 'SENT' | 'FAILED';
      error?: string;
    },
  ): Promise<string | null> {
    try {
      if (id) {
        await this.prisma.notificationLog.updateMany({
          where: { id },
          data: { status: row.status, error: row.error ?? null },
        });
        return id;
      }
      const created = await this.prisma.notificationLog.create({
        data: { channel: 'EMAIL', ...row, error: row.error ?? null },
        select: { id: true },
      });
      return created.id;
    } catch (e) {
      this.logger.warn(
        `NotificationLog не оновлено (${row.template}): ${e instanceof Error ? e.message : String(e)}`,
      );
      return id;
    }
  }

  /** Пауза між повторами; false — повтор скасовано. */
  private pause(ms: number, signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve(true);
      }, ms);
      timer.unref();
      const onAbort = () => {
        clearTimeout(timer);
        resolve(false);
      };
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  private async load(id: string): Promise<BookingMail | null> {
    const b = await this.prisma.booking.findUnique({
      where: { id },
      select: {
        id: true,
        number: true,
        publicToken: true,
        startsAt: true,
        customerName: true,
        customerPhone: true,
        customerEmail: true,
        carMake: true,
        carModel: true,
        carYear: true,
        carPlate: true,
        comment: true,
        estimatedMin: true,
        branch: {
          select: {
            name: true,
            city: true,
            address: true,
            phone: true,
            email: true,
            lat: true,
            lng: true,
          },
        },
        services: {
          select: { nameSnapshot: true, priceSnapshot: true, priceType: true },
          orderBy: { service: { sortOrder: 'asc' } },
        },
      },
    });
    if (!b) {
      this.logger.warn(`Заявку ${id} не знайдено — листи не надіслано`);
      return null;
    }
    return {
      ...b,
      number: formatBookingNumber(b.number),
      services: b.services.map((s) => ({
        name: s.nameSnapshot,
        priceUah: s.priceSnapshot,
        priceType: s.priceType,
      })),
    };
  }
}
