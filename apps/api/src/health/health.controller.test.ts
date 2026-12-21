import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

async function makeController(queryRaw: () => Promise<unknown>): Promise<HealthController> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: PrismaService, useValue: { $queryRaw: vi.fn(queryRaw) } }],
  }).compile();
  return moduleRef.get(HealthController);
}

describe('HealthController', () => {
  it('повідомляє db: up, коли БД відповідає', async () => {
    const c = await makeController(async () => [{ '?column?': 1 }]);
    await expect(c.check()).resolves.toEqual({ status: 'ok', db: 'up' });
  });

  it('повідомляє db: down, коли БД недоступна, і не падає', async () => {
    const c = await makeController(async () => {
      throw new Error('ECONNREFUSED');
    });
    await expect(c.check()).resolves.toEqual({ status: 'ok', db: 'down' });
  });
});
