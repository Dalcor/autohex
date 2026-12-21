import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { seed } from '../src/seed/seed';

/** `npm run db:seed` — демо-дані в базу з DATABASE_URL. Логіка — src/seed/seed.ts. */
async function main(): Promise<void> {
  const url = process.env.DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex';
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
  try {
    await seed(prisma);
    process.stdout.write(`Сід виконано: ${new URL(url).pathname.slice(1)}\n`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
