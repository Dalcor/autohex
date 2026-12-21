import {
  TEST_CLIENT_FETCH_HEADER,
  TEST_NOW_HEADER,
  apiMessages,
  branchListSchema,
  type BranchList,
} from '@autohex/contracts';
import type { Page } from '@playwright/test';
import { API_URL, TEST_NOW, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * M2: чотири стани блоків з філіями (/branches, герой і секція головної, підвал) і AC-M0-11.
 * Дані завантажуються на сервері Next; щоб перехопити запит, тест просить сервер не робити prefetch
 * (заголовок x-test-client-fetch, лише в e2e, D-200) — тоді блок бере дані в браузері через /api/branches.
 */
async function clientFetchOnly(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date(TEST_NOW));
  await page.setExtraHTTPHeaders({ [TEST_NOW_HEADER]: TEST_NOW, [TEST_CLIENT_FETCH_HEADER]: '1' });
}

async function seededBranches(
  request: import('@playwright/test').APIRequestContext,
): Promise<BranchList> {
  const res = await request.get(`${API_URL}/branches`, {
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
  });
  return branchListSchema.parse(await res.json());
}

const json = (body: unknown) => ({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify(body),
});
const ERROR_TEXT = 'Не вдалося завантажити філії. Спробуйте ще раз.';

test.describe('M2 стани /branches', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('завантаження: скелетон 3 рядків тієї ж висоти, потім дані', async ({ page }, testInfo) => {
    await clientFetchOnly(page);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/branches', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    const list = page.getByTestId('branches-list');
    await expect(list.locator('ul[aria-hidden="true"] > li')).toHaveCount(3);
    const loadingHeight = (await list.boundingBox())?.height ?? 0;
    await saveScreenshot(page, testInfo, 'M2', 'branches-loading');
    release();
    await expect(page.getByTestId('branch-obolon')).toBeVisible();
    const loadedHeight = (await list.boundingBox())?.height ?? 0;
    // Скелетон повторює рядок: різниця — лише текст, а не стрибок на пів екрана.
    expect(Math.abs(loadedHeight - loadingHeight)).toBeLessThan(loadedHeight * 0.25);
  });

  test('порожній: «Філії скоро з’являться.» і дія — подзвонити', async ({ page }, testInfo) => {
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) => route.fulfill(json([])));
    await page.goto('/branches');
    const list = page.getByTestId('branches-list');
    await expect(list).toContainText('Філії скоро з’являться.');
    await expect(list.getByRole('link', { name: /Подзвонити/ })).toHaveAttribute(
      'href',
      /^tel:\+380/,
    );
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M2', 'branches-empty');
  });

  test('помилка 500: інлайн «Не вдалося завантажити філії…» без кодів, повтор показує дані', async ({
    page,
  }, testInfo) => {
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Internal Server Error' }),
      }),
    );
    await page.goto('/branches');
    const alert = page.getByTestId('branches-list').getByRole('alert');
    await expect(alert).toContainText(ERROR_TEXT, { timeout: 15_000 });
    expect(await visibleText(alert)).not.toMatch(TECH_LEAK);
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);
    expect((await alert.boundingBox())?.height).toBeLessThan(240);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M2', 'branches-error');

    await page.unroute('**/api/branches');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByTestId('branch-teremky')).toBeVisible();
    await expect(page.getByTestId('branches-list').getByRole('alert')).toHaveCount(0);
  });

  test('немає мережі: «Немає з’єднання з сервером…»', async ({ page }) => {
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) => route.abort('internetdisconnected'));
    await page.goto('/branches');
    await expect(page.getByTestId('branches-list').getByRole('alert')).toContainText(
      apiMessages.network,
      { timeout: 15_000 },
    );
  });
});

test.describe('M2 головна: герой і секція «Філії» з GET /branches', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('AC-M0-11 рядок героя «3 філії в Києві: Оболонь · Позняки · Теремки» з даних, райони ведуть на карту', async ({
    page,
    freezeTime,
    request,
  }) => {
    await freezeTime();
    await page.goto('/');
    const line = page.getByTestId('hero-branches');
    await expect(line).toHaveText(/^\s*3 філії в Києві:\s*Оболонь\s*·\s*Позняки\s*·\s*Теремки\s*$/);
    for (const b of await seededBranches(request)) {
      const district = b.name.replace('AutoHex ', '');
      const link = line.getByRole('link', { name: new RegExp(`^${district}:`) });
      await expect(link).toHaveAttribute(
        'href',
        `https://www.google.com/maps/search/?api=1&query=${b.lat},${b.lng}`,
      );
      await expect(link).toHaveAttribute('target', '_blank');
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(48);
    }
    // Секція «Філії» — статус на зараз з API.
    const section = page.getByTestId('home-branches');
    await expect(section.getByTestId('branch-obolon')).toContainText('Відкрито до 19:00');
    await expect(section.getByTestId('branch-teremky')).toContainText(
      'пн–пт 08:00–18:00, сб 09:00–15:00, нд — вихідний',
    );
  });

  test('AC-M0-11 кількість і райони беруться з даних: 2 філії → «2 філії в Києві: Оболонь · Позняки»', async ({
    page,
    request,
  }) => {
    const two = (await seededBranches(request)).slice(0, 2);
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) => route.fulfill(json(two)));
    await page.goto('/');
    await expect(page.getByTestId('hero-branches')).toHaveText(
      /^\s*2 філії в Києві:\s*Оболонь\s*·\s*Позняки\s*$/,
    );
    await expect(page.getByTestId('home-branches').getByRole('listitem')).toHaveCount(2);
  });

  test('головна: стани героя і секції — скелетон, помилка з повтором', async ({
    page,
  }, testInfo) => {
    await clientFetchOnly(page);
    let fail = true;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/branches', async (route) => {
      await gate;
      if (fail) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
      } else {
        await route.continue();
      }
    });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const hero = page.getByTestId('hero-branches');
    await expect(hero).toHaveAttribute('aria-hidden', 'true');
    // AC-M0-02 і під час завантаження: кнопка запису в першому екрані.
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' }),
    ).toBeInViewport();
    await saveScreenshot(page, testInfo, 'M2', 'home-loading', { fullPage: false });

    release();
    await expect(hero.getByRole('alert')).toContainText(ERROR_TEXT, { timeout: 15_000 });
    await expect(page.getByTestId('home-branches').getByRole('alert')).toContainText(ERROR_TEXT);
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M2', 'home-error', { fullPage: false });

    fail = false;
    await hero.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(hero).toContainText('3 філії в Києві:');
    // Той самий кеш: секція й підвал оновились разом з героєм.
    await expect(page.getByTestId('home-branches').getByTestId('branch-pozniaky')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('044 334 12 92');
  });

  test('головна і /branches без помилок у консолі (гідратація даних з сервера)', async ({
    page,
    freezeTime,
  }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200));
    });
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));
    await freezeTime();
    for (const p of ['/', '/branches']) {
      await page.goto(p);
      await page.evaluate(() => document.fonts.ready);
    }
    expect(errors).toEqual([]);
  });
});
