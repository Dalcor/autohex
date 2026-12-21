import {
  ACTIVE_BOOKING_STATUSES,
  bookingMessages,
  createBookingResponseSchema,
  daysBetween,
  duplicateBookingMessage,
  formatBookingNumber,
  formatKyivDateTime,
  formatKyivTime,
  kyivDateKey,
  kyivIso,
  slotTakenMessage,
  slotUnavailableMessage,
  type CreateBooking,
  type CreateBookingResponse,
  type PublicBooking,
} from '@autohex/contracts';
import { Injectable } from '@nestjs/common';
import { randomBytes, randomInt } from 'node:crypto';
import { Clock } from '../clock/clock';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../prisma/prisma.service';
import { BookingEvents } from './booking-events';
import { buildIcs } from './ics';
import { bookingWindow, isSlotStart, isWithinWindow, nearestFreeSlots } from './slots';
import { SlotsService, type SlotBranch } from './slots.service';

/** Скільки зберігаємо відповідь за ключем ідемпотентності (docs/spec.md, M3 «Стани»). */
const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** Ключ ідемпотентності: UUID або інший випадковий рядок з безпечних символів. */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;

/** Те, що повертає транзакція створення: готова відповідь або «слот повний». */
type TxResult =
  | { kind: 'created'; response: CreateBookingResponse; bookingId: string; email: string | null }
  | { kind: 'replay'; response: CreateBookingResponse }
  | { kind: 'full' };

function publicBranch(b: SlotBranch) {
  return { name: b.name, address: b.address, lat: b.lat, lng: b.lng, phone: b.phone };
}

/** Онлайн-запис (docs/spec.md, M3): створення заявки, сторінка успіху, подія календаря. */
@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly slots: SlotsService,
    private readonly events: BookingEvents,
  ) {}

  /**
   * POST /bookings. Місткість слоту перевіряється в транзакції під блокуванням рядка філії
   * (`SELECT … FOR UPDATE`): два одночасні запити на останнє місце виконуються по черзі (AC-M3-05).
   */
  async create(input: CreateBooking, idempotencyKey?: string): Promise<CreateBookingResponse> {
    const now = this.clock.now();
    if (input.website) return this.honeypot(input);

    const key = this.checkKey(idempotencyKey);
    if (key) {
      const stored = await this.storedResponse(this.prisma, key, now);
      if (stored) return stored;
    }

    const branch = await this.slots.branch(input.branchSlug);
    const services = await this.prisma.service.findMany({
      where: { slug: { in: input.serviceSlugs }, isActive: true },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      select: { id: true, name: true, priceUah: true, priceType: true, durationMin: true },
    });
    if (services.length !== input.serviceSlugs.length) {
      throw ApiException.validation(
        { serviceSlugs: bookingMessages.servicesUnavailable },
        bookingMessages.servicesUnavailable,
      );
    }

    const startsAt = new Date(input.startsAt);
    if (!isSlotStart(branch.hours, startsAt) || !isWithinWindow(startsAt, now)) {
      throw await this.conflict(branch, startsAt, now, slotUnavailableMessage);
    }

    const result = await this.prisma.$transaction(async (tx): Promise<TxResult> => {
      // Черга на філію: наступний запит чекає коміту попереднього і бачить його заявку.
      await tx.$queryRaw`SELECT id FROM "Branch" WHERE id = ${branch.id} FOR UPDATE`;
      if (key) {
        const stored = await this.storedResponse(tx, key, now);
        if (stored) return { kind: 'replay', response: stored };
      }
      const active = {
        branchId: branch.id,
        startsAt,
        status: { in: [...ACTIVE_BOOKING_STATUSES] },
      };
      const duplicate = await tx.booking.findFirst({
        where: { ...active, customerPhone: input.customer.phone },
        select: { number: true },
      });
      if (duplicate) {
        throw ApiException.conflict(duplicateBookingMessage(formatBookingNumber(duplicate.number)));
      }
      if ((await tx.booking.count({ where: active })) >= branch.slotCapacity) {
        return { kind: 'full' };
      }

      const booking = await tx.booking.create({
        data: {
          publicToken: randomBytes(32).toString('base64url'),
          branchId: branch.id,
          startsAt,
          customerName: input.customer.name,
          customerPhone: input.customer.phone,
          customerEmail: input.customer.email ?? null,
          carMake: input.car.make,
          carModel: input.car.model,
          carYear: input.car.year ?? null,
          carPlate: input.car.plate ?? null,
          comment: input.comment ?? null,
          estimatedUah: services.reduce((sum, s) => sum + s.priceUah, 0),
          estimatedMin: services.reduce((sum, s) => sum + s.durationMin, 0),
          consentAt: now,
          services: {
            create: services.map((s) => ({
              serviceId: s.id,
              nameSnapshot: s.name,
              priceSnapshot: s.priceUah,
              priceType: s.priceType,
            })),
          },
        },
        select: { id: true, number: true, publicToken: true, customerEmail: true },
      });
      const response: CreateBookingResponse = {
        number: formatBookingNumber(booking.number),
        publicToken: booking.publicToken,
        startsAt: kyivIso(startsAt),
        branch: publicBranch(branch),
      };
      if (key) {
        // Прострочений ключ (старший за 24 год) перезаписується.
        await tx.idempotencyKey.upsert({
          where: { key },
          create: { key, response, createdAt: now },
          update: { response, createdAt: now },
        });
      }
      return { kind: 'created', response, bookingId: booking.id, email: booking.customerEmail };
    });

    if (result.kind === 'full') throw await this.conflict(branch, startsAt, now, slotTakenMessage);
    if (result.kind === 'created') {
      void this.events.emitCreated({
        bookingId: result.bookingId,
        number: result.response.number,
        branchId: branch.id,
        startsAt,
        customerEmail: result.email,
      });
      void this.prisma.idempotencyKey
        .deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - IDEMPOTENCY_TTL_MS) } } })
        .catch(() => undefined);
    }
    return result.response;
  }

  /** GET /bookings/public/:token — дані для сторінки успіху, без телефону й email (AC-M3-15). */
  async getPublic(token: string): Promise<PublicBooking> {
    const b = await this.prisma.booking.findUnique({
      where: { publicToken: token },
      select: {
        number: true,
        status: true,
        startsAt: true,
        estimatedUah: true,
        estimatedMin: true,
        branch: {
          select: {
            slug: true,
            name: true,
            city: true,
            address: true,
            phone: true,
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
    if (!b) throw ApiException.notFound(bookingMessages.bookingNotFound);
    return {
      number: formatBookingNumber(b.number),
      status: b.status,
      startsAt: kyivIso(b.startsAt),
      branch: b.branch,
      services: b.services.map((s) => ({
        name: s.nameSnapshot,
        priceUah: s.priceSnapshot,
        priceType: s.priceType,
      })),
      estimatedUah: b.estimatedUah,
      estimatedMin: b.estimatedMin,
    };
  }

  /** Подія календаря для «Додати в календар» (AC-M3-16): дата, час, адреса філії. */
  async calendar(token: string): Promise<{ filename: string; body: string }> {
    const b = await this.getPublic(token);
    const start = new Date(b.startsAt);
    const minutes = Math.max(b.estimatedMin, 30);
    const address = `${b.branch.address}, ${b.branch.city}`;
    const body = buildIcs({
      uid: `${b.number}@autohex`,
      start,
      end: new Date(start.getTime() + minutes * 60_000),
      stamp: this.clock.now(),
      summary: `${b.branch.name}: запис ${b.number}`,
      location: address,
      description:
        `Номер запису ${b.number}. ${b.services.map((s) => s.name).join(', ')}.\n` +
        `Телефон філії: ${b.branch.phone}.`,
      geo: { lat: b.branch.lat, lng: b.branch.lng },
    });
    return { filename: `autohex-${b.number}.ics`, body };
  }

  /** 409 з найближчими вільними часами після обраного (або найближчими взагалі). */
  private async conflict(
    branch: SlotBranch,
    startsAt: Date,
    now: Date,
    message: (nearest: string[]) => string,
  ): Promise<ApiException> {
    const { today, lastDate } = bookingWindow(now);
    const requested = kyivDateKey(startsAt);
    const from = requested > today && requested <= lastDate ? requested : today;
    const days = await this.slots.days(branch, from, daysBetween(from, lastDate) + 1, now);
    let nearest = nearestFreeSlots(days, startsAt);
    if (nearest.length === 0) nearest = nearestFreeSlots(days, now);
    const labels = nearest.map((at) =>
      kyivDateKey(at) === requested ? formatKyivTime(at) : formatKyivDateTime(at),
    );
    const text = message(labels);
    return new ApiException('CONFLICT', text, { startsAt: text });
  }

  /** Заповнений honeypot: бот бачить звичайний успіх, але нічого не зберігається (AC-M3-13). */
  private async honeypot(input: CreateBooking): Promise<CreateBookingResponse> {
    const branch = await this.prisma.branch.findFirst({
      where: { slug: input.branchSlug, isActive: true },
      select: { name: true, address: true, lat: true, lng: true, phone: true },
    });
    return {
      number: formatBookingNumber(randomInt(1000, 10_000)),
      publicToken: randomBytes(32).toString('base64url'),
      startsAt: input.startsAt,
      branch: branch ?? { name: 'AutoHex', address: '', lat: 0, lng: 0, phone: '' },
    };
  }

  private checkKey(raw: string | undefined): string | undefined {
    if (raw === undefined || raw === '') return undefined;
    if (!IDEMPOTENCY_KEY.test(raw)) {
      throw ApiException.validation({ 'idempotency-key': 'Невалідний ключ запиту.' });
    }
    return raw;
  }

  private async storedResponse(
    db: Pick<PrismaService, 'idempotencyKey'>,
    key: string,
    now: Date,
  ): Promise<CreateBookingResponse | null> {
    const row = await db.idempotencyKey.findUnique({ where: { key } });
    if (!row || now.getTime() - row.createdAt.getTime() > IDEMPOTENCY_TTL_MS) return null;
    const parsed = createBookingResponseSchema.safeParse(row.response);
    return parsed.success ? parsed.data : null;
  }
}
