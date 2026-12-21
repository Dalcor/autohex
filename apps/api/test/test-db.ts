import { execFileSync } from 'node:child_process';
import path from 'node:path';

const API_ROOT = path.resolve(__dirname, '..');

/**
 * Окрема тестова база для інтеграційних юніт-тестів набору `suite`: з TEST_DATABASE_URL
 * (за замовчуванням …/autohex_test) береться сервер, назва — `<база без _test>_<suite>_test`,
 * напр. autohex_m1_services_test. Так тести API не стирають базу e2e і не заважають один одному.
 */
export function testDbUrl(suite: string): string {
  const url = new URL(
    process.env.TEST_DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex_test',
  );
  const base = decodeURIComponent(url.pathname.slice(1)).replace(/_test$/, '');
  url.pathname = `/${base}_${suite}_test`;
  return url.href;
}

/**
 * Скидає базу набору до стану після сиду: порожня схема → усі міграції → сід
 * (той самий скрипт, що й `npm run db:reset:test`, D-036). Потрібен запущений PostgreSQL (`npm run db:up`).
 */
export function resetTestDb(url: string): void {
  execFileSync('npx', ['tsx', 'prisma/reset-test.ts'], {
    cwd: API_ROOT,
    env: { ...process.env, TEST_DATABASE_URL: url, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
