import { defineConfig, devices } from '@playwright/test';

/**
 * E2E за docs/user-flows.md. Playwright сам піднімає API (NODE_ENV=test, тестова база) і web.
 * Порти й база — з оточення, щоб паралельні модулі у своїх worktree не заважали один одному (D-030):
 *   WEB_PORT (3000), API_PORT (4000), TEST_DATABASE_URL (…/autohex_test).
 * Скріншоти зберігаються в docs/screenshots/<модуль>/ самими тестами (див. .claude/agents/e2e-tester.md).
 */
const WEB_PORT = Number(process.env.WEB_PORT ?? 3000);
const API_PORT = Number(process.env.API_PORT ?? 4000);
const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex_test';
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  // Усі тести ділять одну тестову базу, а фікстура resetDb її стирає — тому без паралельності (D-037).
  fullyParallel: false,
  workers: 1,
  retries: CI ? 1 : 0,
  reporter: CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${WEB_PORT}`, locale: 'uk-UA', trace: 'retain-on-failure' },
  projects: [
    // mobile — 360 px: найвужчий поширений Android; саме цю ширину вимагає design.md.
    { name: 'mobile', use: { ...devices['Pixel 7'], viewport: { width: 360, height: 740 } } },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      // API зі збірки (не tsx: потрібні метадані декораторів), перед стартом — чиста тестова база.
      command:
        'npm run build -w @autohex/contracts && npm run build -w @autohex/api && ' +
        'npm run db:reset:test -w @autohex/api && npm run start:test -w @autohex/api',
      cwd: '../..',
      url: `http://localhost:${API_PORT}/health`,
      env: {
        PORT: String(API_PORT),
        NODE_ENV: 'test',
        DATABASE_URL: TEST_DATABASE_URL,
        TEST_DATABASE_URL,
        WEB_PORT: String(WEB_PORT),
      },
      reuseExistingServer: !CI,
      timeout: 120_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: CI ? 'npm run start' : 'npm run dev',
      url: `http://localhost:${WEB_PORT}`,
      env: {
        WEB_PORT: String(WEB_PORT),
        API_PORT: String(API_PORT),
        API_URL: `http://localhost:${API_PORT}`,
        // serverApiFetch пересилає x-test-now у API лише в e2e.
        E2E_FORWARD_TEST_NOW: '1',
      },
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
  ],
});
