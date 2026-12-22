import type { HealthResponse } from '@autohex/contracts';
import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** GET /health — для Render health check і e2e: API живе, БД доступна чи ні. */
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check(): Promise<HealthResponse> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', db: 'up' };
    } catch {
      return { status: 'ok', db: 'down' };
    }
  }
}
