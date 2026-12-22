import type { ServicesResponse } from '@autohex/contracts';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Публічний каталог послуг (docs/spec.md, M1). */
@Injectable()
export class ServicesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Категорії з активними послугами за `sortOrder` (AC-M1-02). Категорія без активних послуг
   * не повертається, щоб на сторінці не було порожнього таба (D-101).
   */
  async catalog(): Promise<ServicesResponse> {
    const categories = await this.prisma.serviceCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: {
        slug: true,
        name: true,
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            slug: true,
            name: true,
            description: true,
            priceType: true,
            priceUah: true,
            durationMin: true,
            isPopular: true,
          },
        },
      },
    });
    return { categories: categories.filter((c) => c.services.length > 0) };
  }
}
