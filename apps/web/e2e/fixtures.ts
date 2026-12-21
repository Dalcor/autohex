import { TEST_NOW_HEADER, type TestMail } from '@autohex/contracts';
// Параметр фікстури названо provide, а не use: правило react-hooks сприймає use() як хук React.
import { test as base, expect, type Page } from '@playwright/test';
import { resolveApiUrl } from '../src/lib/api-url';

/** «Зараз» усіх сценаріїв: середа 2027-01-13 09:10, Київ (docs/user-flows.md, «Тестові дані»). */
export const TEST_NOW = '2027-01-13T09:10:00+02:00';

/** API напряму (не через rewrite Next) — для службових /__test__/* запитів. */
export const API_URL = resolveApiUrl();

/** Адміністратор із сиду (docs/user-flows.md, «Тестові дані»; apps/api/src/seed/admin.ts). */
export const ADMIN = {
  email: 'admin@autohex.local',
  password: 'admin-local-only',
  name: 'Адміністратор',
} as const;

/**
 * Вхід адміністратора в контексті сторінки: POST /api/auth/login (через rewrite сайту, як браузер),
 * cookie ah_session лягає в cookie-сховище контексту. Вхід — з «зараз» = TEST_NOW, щоб сесія (7 днів)
 * була дійсною і для зафіксованого часу сценаріїв, і для реального.
 */
export async function loginAsAdmin(page: Page): Promise<void> {
  const res = await page.request.post('/api/auth/login', {
    data: { email: ADMIN.email, password: ADMIN.password },
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
  });
  expect(res.status(), 'вхід адміністратора з сиду (POST /api/auth/login)').toBe(200);
}

type Fixtures = {
  /** Чиста тестова база + сід, порожня mock-пошта, скинуті ліміти (POST /__test__/reset). */
  resetDb: () => Promise<void>;
  /**
   * Фіксує «зараз» і в браузері (page.clock), і в API (заголовок x-test-now на всі запити сторінки).
   * Без аргументу — TEST_NOW.
   */
  freezeTime: (iso?: string) => Promise<void>;
  /** Листи mock-пошти (GET /__test__/mail). */
  readMail: () => Promise<TestMail[]>;
  /**
   * Сторінка з увійденим адміністратором (cookie ah_session у контексті). Сторінку ще не відкрито —
   * тест сам робить `adminPage.goto('/admin/bookings')`. Успішний вхід обнуляє ліміт спроб (M4).
   */
  adminPage: Page;
};

export const test = base.extend<Fixtures>({
  resetDb: async ({ request }, provide) => {
    await provide(async () => {
      const res = await request.post(`${API_URL}/__test__/reset`);
      expect(res.status(), 'POST /__test__/reset (API має працювати з NODE_ENV=test)').toBe(204);
    });
  },

  freezeTime: async ({ page }, provide) => {
    await provide(async (iso = TEST_NOW) => {
      await page.clock.setFixedTime(new Date(iso));
      await page.setExtraHTTPHeaders({ [TEST_NOW_HEADER]: iso });
    });
  },

  readMail: async ({ request }, provide) => {
    await provide(async () => {
      const res = await request.get(`${API_URL}/__test__/mail`);
      expect(res.ok()).toBeTruthy();
      const body = (await res.json()) as { items: TestMail[] };
      return body.items;
    });
  },

  adminPage: async ({ page }, provide) => {
    await loginAsAdmin(page);
    await provide(page);
  },
});

export { expect };
