import type { PrismaClient } from '../generated/prisma/client';

/**
 * Демо-дані (docs/user-flows.md, «Тестові дані»): 3 філії, 20 послуг, адміністратор.
 * Наповнюють модулі: послуги — M1, філії — M2, адміністратор — M4. Сід ідемпотентний:
 * запускається і на чистій базі (db:reset:test, POST /__test__/reset), і повторно на dev-базі.
 * M0 моделей не має, тому сід поки нічого не пише.
 */
export async function seed(prisma: PrismaClient): Promise<void> {
  void prisma;
}
