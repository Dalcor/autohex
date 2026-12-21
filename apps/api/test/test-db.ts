import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';

const API_ROOT = path.resolve(__dirname, '..');
/** Корінь робочої копії (worktree): apps/api → ../.. */
const REPO_ROOT = path.resolve(API_ROOT, '../..');

/**
 * Префікс баз робочої копії з назви її теки: autohex-m1 → autohex_m1, autohex-step1 → autohex_step1,
 * autohex (CI, основна копія) → autohex. Так паралельні worktree ніколи не ділять базу тестів (D-107).
 */
export function worktreeDbPrefix(repoRoot: string = REPO_ROOT): string {
  const slug = path
    .basename(repoRoot)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) return 'autohex';
  return slug === 'autohex' || slug.startsWith('autohex_') ? slug : `autohex_${slug}`;
}

/**
 * Тестова база набору `suite`. Сервер і облікові дані — з TEST_DATABASE_URL (за замовчуванням
 * localhost:5432, autohex/autohex). Назва:
 * - задано TEST_DATABASE_URL → `<її назва без _test>_<suite>_test` (autohex_m1_test → autohex_m1_services_test);
 * - не задано → `<префікс теки worktree>_<suite>_test` (D-107).
 */
export function testDbUrl(
  suite: string,
  env: Record<string, string | undefined> = process.env,
  repoRoot: string = REPO_ROOT,
): string {
  const url = new URL(
    env.TEST_DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex_test',
  );
  const base = env.TEST_DATABASE_URL
    ? decodeURIComponent(url.pathname.slice(1)).replace(/_test$/, '')
    : worktreeDbPrefix(repoRoot);
  url.pathname = `/${base}_${suite}_test`;
  return url.href;
}

export type TestDb = { url: string; release: () => Promise<void> };

/**
 * Готує базу набору: бере advisory lock на її назву (на весь набір, до `release`), щоб два одночасні
 * `npm run check` в одній робочій копії не скидали базу один одному, потім скидає її до стану після сиду
 * (порожня схема → міграції → сід, той самий скрипт, що `npm run db:reset:test`, D-036).
 * PostgreSQL недоступний → коротка помилка з підказкою `npm run db:up`, а не стек.
 */
export async function acquireTestDb(suite: string): Promise<TestDb> {
  const url = testDbUrl(suite);
  const dbName = decodeURIComponent(new URL(url).pathname.slice(1));
  const admin = new URL(url);
  admin.pathname = '/postgres';
  admin.search = '';
  const lock = new Client({ connectionString: admin.href });
  try {
    await lock.connect();
  } catch {
    await lock.end().catch(() => undefined);
    throw new Error(
      `PostgreSQL недоступний (${admin.host}). Інтеграційні тести API потребують бази: запустіть \`npm run db:up\` ` +
        'або задайте TEST_DATABASE_URL.',
    );
  }
  await lock.query('SELECT pg_advisory_lock(hashtext($1))', [dbName]);
  try {
    execFileSync('npx', ['tsx', 'prisma/reset-test.ts'], {
      cwd: API_ROOT,
      env: { ...process.env, TEST_DATABASE_URL: url, DATABASE_URL: url },
      stdio: 'pipe',
    });
  } catch (e) {
    await lock.end().catch(() => undefined);
    const stderr = (e as { stderr?: Buffer }).stderr?.toString().trim().split('\n').slice(-3);
    throw new Error(`Не вдалося підготувати тестову базу «${dbName}»: ${stderr?.join(' ') ?? e}`);
  }
  return {
    url,
    // Закриття з’єднання знімає session-level lock.
    release: () => lock.end(),
  };
}
