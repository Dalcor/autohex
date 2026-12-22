import { PrismaPg } from '@prisma/adapter-pg';
import { execFileSync } from 'node:child_process';
import { PrismaClient } from '../src/generated/prisma/client';

/**
 * `npm run db:reset:test` — тестова база з нуля: порожня схема → усі міграції (`migrate deploy`) → сід.
 * База: TEST_DATABASE_URL, інакше DATABASE_URL, інакше локальна autohex_test (створюється, якщо її немає).
 * Захист: назва бази має закінчуватися на `_test`, щоб не стерти dev- чи production-дані (D-036).
 */
const url = new URL(
  process.env.TEST_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgresql://autohex:autohex@localhost:5432/autohex_test',
);
const dbName = decodeURIComponent(url.pathname.slice(1));
const schema = url.searchParams.get('schema') ?? 'public';
const quote = (id: string) => `"${id.replace(/"/g, '""')}"`;

const client = (u: URL) =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString: u.href }) });

async function ensureDatabase(): Promise<void> {
  const admin = new URL(url.href);
  admin.pathname = '/postgres';
  admin.search = '';
  const prisma = client(admin);
  try {
    const rows = await prisma.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_database WHERE datname = ${dbName}`;
    if (!rows.length) await prisma.$executeRawUnsafe(`CREATE DATABASE ${quote(dbName)}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function emptySchema(): Promise<void> {
  const prisma = client(url);
  try {
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS ${quote(schema)} CASCADE`);
    await prisma.$executeRawUnsafe(`CREATE SCHEMA ${quote(schema)}`);
  } finally {
    await prisma.$disconnect();
  }
}

async function main(): Promise<void> {
  if (!dbName.endsWith('_test')) {
    console.error(
      `Відмовлено: база «${dbName}» не тестова. Вкажіть TEST_DATABASE_URL з назвою бази на _test.`,
    );
    process.exit(1);
  }
  await ensureDatabase();
  await emptySchema();
  const env = { ...process.env, DATABASE_URL: url.href };
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit', env });
  execFileSync('npx', ['tsx', 'prisma/seed.ts'], { stdio: 'inherit', env });
  process.stdout.write(`Тестову базу «${dbName}» скинуто і наповнено.\n`);
}

main().catch((e: unknown) => {
  console.error(e);
  process.exit(1);
});
