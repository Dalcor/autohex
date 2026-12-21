import { branchMessages, type Branch } from '@autohex/contracts';
import { Injectable } from '@nestjs/common';
import { Clock } from '../clock/clock';
import { ApiException } from '../common/api-exception';
import { PrismaService } from '../prisma/prisma.service';
import { branchStatus } from './branch-status';

const select = {
  id: true,
  slug: true,
  name: true,
  city: true,
  address: true,
  phone: true,
  lat: true,
  lng: true,
  hours: {
    select: { weekday: true, opensAt: true, closesAt: true },
    orderBy: { weekday: 'asc' },
  },
} as const;

type BranchRow = {
  id: string;
  slug: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  lat: number;
  lng: number;
  hours: { weekday: number; opensAt: string | null; closesAt: string | null }[];
};

/** Філії для сайту й майстра запису (docs/spec.md, M2). Лише активні; email і місткість не віддаються. */
@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
  ) {}

  async list(): Promise<Branch[]> {
    const rows = await this.prisma.branch.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select,
    });
    const now = this.clock.now();
    return rows.map((r) => this.toDto(r, now));
  }

  /** Одна активна філія; невідома або вимкнена — 404 «Такої філії немає» (AC-M2-05). */
  async getBySlug(slug: string): Promise<Branch> {
    const row = await this.prisma.branch.findFirst({ where: { slug, isActive: true }, select });
    if (!row) throw ApiException.notFound(branchMessages.notFound);
    return this.toDto(row, this.clock.now());
  }

  private toDto(row: BranchRow, now: Date): Branch {
    return { ...row, ...branchStatus(row.hours, now) };
  }
}
