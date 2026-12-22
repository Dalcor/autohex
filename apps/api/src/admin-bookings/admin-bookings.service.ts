import {
  ACTIVE_BOOKING_STATUSES,
  addDays,
  adminBookingMessages,
  bookingStatuses,
  canChangeStatus,
  finalStatusMessage,
  forbiddenTransitionMessage,
  formatBookingNumber,
  isFinalStatus,
  kyivDateKey,
  kyivIso,
  kyivLocalToUtc,
  sameStatusMessage,
  slotTakenMessage,
  slotUnavailableMessage,
  type AdminBooking,
  type AdminBookingList,
  type AdminBookingsQuery,
  type AuthUser,
  type BookingStatus,
  type BookingStatusCounts,
  type ChangeBookingStatus,
  type UpdateAdminBooking,
} from '@autohex/contracts';
import { Injectable } from '@nestjs/common';
import { BookingEvents } from '../bookings/booking-events';
import { bookingWindow, isSlotStart } from '../bookings/slots';
import { SlotsService } from '../bookings/slots.service';
import { Clock } from '../clock/clock';
import { ApiException } from '../common/api-exception';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Найбільший номер, що влазить у Int PostgreSQL: довші числа в пошуку — це вже не номер заявки. */
const MAX_INT = 2_147_483_647;

/** Інший адміністратор змінив статус між читанням і записом. */
const CONCURRENT_CHANGE = 'Заявку щойно змінив інший адміністратор. Оновіть сторінку.';

const orderBySort: Record<AdminBookingsQuery['sort'], Prisma.BookingOrderByWithRelationInput[]> = {
  startsAt: [{ startsAt: 'asc' }, { number: 'asc' }],
  '-startsAt': [{ startsAt: 'desc' }, { number: 'desc' }],
  createdAt: [{ createdAt: 'asc' }, { number: 'asc' }],
  '-createdAt': [{ createdAt: 'desc' }, { number: 'desc' }],
};

/**
 * Пошук `q` (docs/spec.md, M5 «API»): номер («AH-1042» або «1042»), телефон (будь-які 4+ цифри) або ім’я.
 * Рядок, що не схожий ні на що з цього, нічого не знаходить.
 */
export function searchWhere(q: string): Prisma.BookingWhereInput {
  const or: Prisma.BookingWhereInput[] = [];
  const compact = q.replace(/\s+/g, '');
  const number = /^(?:ah-?)?(\d+)$/i.exec(compact);
  if (number?.[1]) {
    const n = Number(number[1]);
    if (n <= MAX_INT) or.push({ number: n });
  }
  const digits = q.replace(/\D/g, '');
  if (digits.length >= 4 && /^[\d\s()+-]+$/.test(q)) {
    or.push({ customerPhone: { contains: digits } });
  }
  if (/\p{L}/u.test(q)) {
    // `%` і `_` у ILIKE — шаблони: «Ол_на» не має знаходити «Олена».
    or.push({ customerName: { contains: escapeLike(q.trim()), mode: 'insensitive' } });
  }
  return or.length ? { OR: or } : { number: -1 };
}

/** Екранування шаблонів LIKE (`\\`, `%`, `_`) для Prisma `contains`. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, '\\$&');
}

/** «Toyota Corolla 2016». */
function carLine(b: { carMake: string; carModel: string; carYear: number | null }): string {
  return [b.carMake, b.carModel, b.carYear ?? undefined].filter(Boolean).join(' ');
}

/** «Заміна передніх гальмівних колодок +1». */
function servicesSummary(names: readonly string[]): string {
  const [first, ...rest] = names;
  if (!first) return '';
  return rest.length ? `${first} +${rest.length}` : first;
}

/** Послуги заявки — у порядку прайсу: категорія, потім послуга (як у M3 при записі). */
const servicesOrder = [
  { service: { category: { sortOrder: 'asc' } } },
  { service: { sortOrder: 'asc' } },
] satisfies Prisma.BookingServiceOrderByWithRelationInput[];

const detailSelect = {
  id: true,
  number: true,
  status: true,
  startsAt: true,
  createdAt: true,
  updatedAt: true,
  customerName: true,
  customerPhone: true,
  customerEmail: true,
  carMake: true,
  carModel: true,
  carYear: true,
  carPlate: true,
  comment: true,
  adminNote: true,
  estimatedUah: true,
  estimatedMin: true,
  branch: { select: { slug: true, name: true, city: true, address: true, phone: true } },
  services: {
    select: { nameSnapshot: true, priceSnapshot: true, priceType: true },
    orderBy: servicesOrder,
  },
  history: {
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      userId: true,
      note: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  },
} satisfies Prisma.BookingSelect;

/** Адмінка: список заявок, картка, зміна статусу, нотатка і перенесення часу (docs/spec.md, M5). */
@Injectable()
export class AdminBookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    private readonly slots: SlotsService,
    private readonly events: BookingEvents,
  ) {}

  /** GET /admin/bookings. Лічильники табів — за тими самими філією, періодом і пошуком, без статусу. */
  async list(query: AdminBookingsQuery): Promise<AdminBookingList> {
    const where: Prisma.BookingWhereInput[] = [];
    if (query.branch) where.push({ branch: { slug: query.branch } });
    if (query.dateFrom) where.push({ startsAt: { gte: kyivLocalToUtc(query.dateFrom, 0) } });
    if (query.dateTo) where.push({ startsAt: { lt: kyivLocalToUtc(addDays(query.dateTo, 1), 0) } });
    if (query.q) where.push(searchWhere(query.q));
    const base: Prisma.BookingWhereInput = { AND: where };
    const filtered: Prisma.BookingWhereInput = query.status
      ? { AND: [...where, { status: { in: query.status } }] }
      : base;

    const [grouped, total, rows] = await Promise.all([
      this.prisma.booking.groupBy({ by: ['status'], where: base, _count: { _all: true } }),
      this.prisma.booking.count({ where: filtered }),
      this.prisma.booking.findMany({
        where: filtered,
        orderBy: orderBySort[query.sort],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: {
          id: true,
          number: true,
          status: true,
          startsAt: true,
          createdAt: true,
          customerName: true,
          customerPhone: true,
          carMake: true,
          carModel: true,
          carYear: true,
          estimatedUah: true,
          branch: { select: { slug: true, name: true } },
          services: {
            select: { nameSnapshot: true, priceType: true },
            orderBy: servicesOrder,
          },
        },
      }),
    ]);

    const counts = Object.fromEntries(bookingStatuses.map((s) => [s, 0])) as BookingStatusCounts;
    for (const g of grouped) counts[g.status] = g._count._all;

    return {
      items: rows.map((r) => ({
        id: r.id,
        number: formatBookingNumber(r.number),
        status: r.status,
        startsAt: kyivIso(r.startsAt),
        branch: r.branch,
        customerName: r.customerName,
        customerPhone: r.customerPhone,
        car: carLine(r),
        servicesSummary: servicesSummary(r.services.map((s) => s.nameSnapshot)),
        estimatedUah: r.estimatedUah,
        estimateFrom: r.services.some((s) => s.priceType === 'FROM'),
        createdAt: kyivIso(r.createdAt),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
      counts,
    };
  }

  /** GET /admin/bookings/:id: повна заявка, послуги і історія (першим — «Створено клієнтом», D-501). */
  async get(id: string): Promise<AdminBooking> {
    const b = await this.prisma.booking.findUnique({ where: { id }, select: detailSelect });
    if (!b) throw ApiException.notFound(adminBookingMessages.notFound);

    const userIds = [...new Set(b.history.flatMap((h) => (h.userId ? [h.userId] : [])))];
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      : [];
    const names = new Map(users.map((u) => [u.id, u.name]));

    return {
      id: b.id,
      number: formatBookingNumber(b.number),
      status: b.status,
      startsAt: kyivIso(b.startsAt),
      createdAt: kyivIso(b.createdAt),
      updatedAt: kyivIso(b.updatedAt),
      branch: b.branch,
      customer: { name: b.customerName, phone: b.customerPhone, email: b.customerEmail },
      car: { make: b.carMake, model: b.carModel, year: b.carYear, plate: b.carPlate },
      comment: b.comment,
      adminNote: b.adminNote,
      estimatedUah: b.estimatedUah,
      estimatedMin: b.estimatedMin,
      services: b.services.map((s) => ({
        name: s.nameSnapshot,
        priceUah: s.priceSnapshot,
        priceType: s.priceType,
      })),
      history: [
        {
          id: `created-${b.id}`,
          fromStatus: null,
          toStatus: 'NEW',
          author: null,
          note: null,
          createdAt: kyivIso(b.createdAt),
        },
        ...b.history.map((h) => ({
          id: h.id,
          fromStatus: h.fromStatus,
          toStatus: h.toStatus,
          author: h.userId ? (names.get(h.userId) ?? null) : null,
          note: h.note,
          createdAt: kyivIso(h.createdAt),
        })),
      ],
    };
  }

  /**
   * PATCH /admin/bookings/:id/status. Лише дозволені переходи (contracts `bookingStatusTransitions`);
   * запис змінюється умовно «where status = прочитаний», тож дві одночасні зміни не перезапишуть одна одну.
   * Подія `statusChanged` — після коміту (точка розширення для сповіщень, D-503).
   */
  async changeStatus(
    id: string,
    body: ChangeBookingStatus,
    admin: AuthUser,
  ): Promise<AdminBooking> {
    const now = this.clock.now();
    const note = body.note ?? null;
    const changed = await this.prisma.$transaction(async (tx) => {
      const b = await tx.booking.findUnique({
        where: { id },
        select: {
          number: true,
          status: true,
          branchId: true,
          startsAt: true,
          customerEmail: true,
        },
      });
      if (!b) throw ApiException.notFound(adminBookingMessages.notFound);
      assertTransition(b.status, body.status);

      const { count } = await tx.booking.updateMany({
        where: { id, status: b.status },
        data: { status: body.status },
      });
      if (count === 0) throw ApiException.conflict(CONCURRENT_CHANGE);
      await tx.bookingStatusChange.create({
        data: {
          bookingId: id,
          fromStatus: b.status,
          toStatus: body.status,
          userId: admin.id,
          note,
          createdAt: now,
        },
      });
      return b;
    });

    void this.events.emitStatusChanged({
      bookingId: id,
      number: formatBookingNumber(changed.number),
      branchId: changed.branchId,
      startsAt: changed.startsAt,
      fromStatus: changed.status,
      toStatus: body.status,
      note,
      changedBy: { id: admin.id, name: admin.name },
      customerEmail: changed.customerEmail,
    });
    return this.get(id);
  }

  /**
   * PATCH /admin/bookings/:id: нотатка адміністратора (автозбереження) і/або перенесення часу.
   * Новий час перевіряється як у M3: слот з графіка філії, у майбутньому, у межах 30 днів, і місткість
   * під блокуванням рядка філії (`SELECT … FOR UPDATE`) — сама заявка місця в новому слоті не рахується (D-504).
   */
  async update(id: string, body: UpdateAdminBooking): Promise<AdminBooking> {
    const now = this.clock.now();
    const current = await this.prisma.booking.findUnique({
      where: { id },
      select: { status: true, startsAt: true, branch: { select: { slug: true } } },
    });
    if (!current) throw ApiException.notFound(adminBookingMessages.notFound);

    const data: Prisma.BookingUpdateInput = {};
    if (body.adminNote !== undefined) data.adminNote = body.adminNote;

    const startsAt = body.startsAt ? new Date(body.startsAt) : undefined;
    if (!startsAt || startsAt.getTime() === current.startsAt.getTime()) {
      if (body.adminNote !== undefined) await this.prisma.booking.update({ where: { id }, data });
      return this.get(id);
    }

    if (isFinalStatus(current.status)) {
      throw new ApiException('CONFLICT', adminBookingMessages.rescheduleFinal, {
        startsAt: adminBookingMessages.rescheduleFinal,
      });
    }
    const branch = await this.slots.branch(current.branch.slug);
    const { lastDate } = bookingWindow(now);
    if (
      !isSlotStart(branch.hours, startsAt) ||
      startsAt.getTime() <= now.getTime() ||
      kyivDateKey(startsAt) > lastDate
    ) {
      throw await this.slots.conflict(branch, startsAt, now, slotUnavailableMessage);
    }

    const full = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Branch" WHERE id = ${branch.id} FOR UPDATE`;
      const taken = await tx.booking.count({
        where: {
          branchId: branch.id,
          startsAt,
          status: { in: [...ACTIVE_BOOKING_STATUSES] },
          id: { not: id },
        },
      });
      if (taken >= branch.slotCapacity) return true;
      const { count } = await tx.booking.updateMany({
        where: { id, status: { in: [...ACTIVE_BOOKING_STATUSES] } },
        data: { ...(body.adminNote !== undefined ? { adminNote: body.adminNote } : {}), startsAt },
      });
      if (count === 0) throw ApiException.conflict(CONCURRENT_CHANGE);
      return false;
    });
    if (full) throw await this.slots.conflict(branch, startsAt, now, slotTakenMessage);
    return this.get(id);
  }
}

/** 409 з поясненням, чому статус не можна змінити (docs/spec.md, M5 «API»). */
export function assertTransition(from: BookingStatus, to: BookingStatus): void {
  if (from === to) throw ApiException.conflict(sameStatusMessage(to));
  if (isFinalStatus(from)) throw ApiException.conflict(finalStatusMessage(from));
  if (!canChangeStatus(from, to)) throw ApiException.conflict(forbiddenTransitionMessage(from, to));
}
