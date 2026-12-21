import type { PrismaClient } from '../generated/prisma/client';
import { seedAdmin } from './admin';
import { seedServices } from './services';
import { seedBranches } from './branches';

/**
 * Демо-дані (docs/user-flows.md, «Тестові дані»): 3 філії, 20 послуг, адміністратор.
 * Наповнюють модулі: послуги — M1, філії — M2, адміністратор — M4. Сід ідемпотентний:
 * запускається і на чистій базі (db:reset:test, POST /__test__/reset), і повторно на dev-базі.
 * Кожен модуль додає сюди один рядок зі своєю функцією.
 */
export async function seed(prisma: PrismaClient): Promise<void> {
  await seedBranches(prisma);
  await seedServices(prisma);
  await seedAdmin(prisma);
}
