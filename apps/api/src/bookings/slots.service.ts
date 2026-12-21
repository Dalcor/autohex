import {
  ACTIVE_BOOKING_STATUSES,
  addDays,
  bookingMessages,
  type BranchHours,
  type SlotDay,
  type SlotsQuery,
  type SlotsResponse,
} from '@autohex/contracts';
import { Injectable } from '@nestjs/common';
import { Clock } from '../clock/clock';
import { ApiException } from '../common/api-exception';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { bookingWindow, buildSlotDays } from './slots';

/** Філія для розрахунку слотів і запису: графік і місткість (місткість назовні не віддається, D-202). */
export type SlotBranch = {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  slotCapacity: number;
  hours: BranchHours[];
};

const branchSelect = {
  id: true,
  slug: true,
  name: true,
  city: true,
  address: true,
  phone: true,
  lat: true,
  lng: true,
  slotCapacity: true,
  hours: { select: { weekday: true, opensAt: true, closesAt: true } },
} satisfies Prisma.BranchSelect;

type Db = Pick<PrismaService, 'booking'> | Prisma.TransactionClient;

/** Вільний час філії (docs/spec.md, M3 «Правила слотів»). */
@Injectable()
export class SlotsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  /** Активна філія за slug або 404 «Такої філії немає». */
  async branch(slug: string): Promise<SlotBranch> {
    const branch = await this.prisma.branch.findFirst({
      where: { slug, isActive: true },
      select: branchSelect,
    });
    if (!branch) throw ApiException.notFound(bookingMessages.branchNotFound);
    return branch;
  }

  /** GET /branches/:slug/slots: `from` за замовчуванням — сьогодні в Києві. */
  async list(slug: string, query: SlotsQuery): Promise<SlotsResponse> {
    const branch = await this.branch(slug);
    const now = this.clock.now();
    const from = query.from ?? bookingWindow(now).today;
    return { days: await this.days(branch, from, query.days, now) };
  }

  /** Дні зі слотами з урахуванням зайнятості активними заявками. `db` — клієнт транзакції, якщо є. */
  async days(
    branch: SlotBranch,
    from: string,
    days: number,
    now: Date,
    db: Db = this.prisma,
  ): Promise<SlotDay[]> {
    // Межі з запасом у добу: київська доба не збігається з UTC.
    const rangeStart = new Date(`${addDays(from, -1)}T00:00:00Z`);
    const rangeEnd = new Date(`${addDays(from, days + 1)}T00:00:00Z`);
    const rows = await db.booking.groupBy({
      by: ['startsAt'],
      where: {
        branchId: branch.id,
        status: { in: [...ACTIVE_BOOKING_STATUSES] },
        startsAt: { gte: rangeStart, lt: rangeEnd },
      },
      _count: { _all: true },
    });
    const taken = new Map(rows.map((r) => [r.startsAt.getTime(), r._count._all]));
    return buildSlotDays({
      hours: branch.hours,
      from,
      days,
      now,
      capacity: branch.slotCapacity,
      taken,
    });
  }
}
