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
import { saveScreenshot, screenshotPath } from '../helpers/screens';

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
    // Підвал не дублює ту саму помилку — лише загальний телефон (D-208).
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByRole('alert')).toHaveCount(0);
    await expect(footer.getByRole('link', { name: /Записатися телефоном/ })).toHaveAttribute(
      'href',
      /^tel:\+380/,
    );
    await expect(page.getByRole('button', { name: 'Спробувати ще раз' })).toHaveCount(1);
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
    // Герой: тихий рядок на місці рядка районів, без рамки, з текстовою кнопкою «Оновити».
    await expect(hero).toHaveAttribute('role', 'alert', { timeout: 15_000 });
    await expect(hero).toContainText('Не вдалося завантажити адреси філій.');
    expect((await hero.boundingBox())?.height).toBeLessThanOrEqual(80);
    // D-208 (M3): помилку одного запиту на головній показує лише герой; секція «Філії» — телефон,
    // швидкий запис — тихий рядок, табло вільного часу сховане.
    await expect(page.getByTestId('home-branches-fallback')).toContainText(
      'Записатися телефоном: 044 334 12 90',
    );
    // Одна помилка на сторінці (route announcer Next.js поза <main> не рахуємо).
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(1);
    await expect(page.getByTestId('hero-slots')).toHaveCount(0);
    await expect(page.getByRole('form', { name: 'Запис за хвилину' })).toContainText(
      'Філію оберете на наступному кроці.',
    );
    await expect(page.getByRole('contentinfo').getByRole('alert')).toHaveCount(0);
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M2', 'home-error', { fullPage: false });
    await saveScreenshot(page, testInfo, 'M3', 'home-error-full');

    fail = false;
    await hero.getByRole('button', { name: 'Оновити' }).click();
    await expect(hero).toContainText('3 філії в Києві:');
    // Той самий кеш: секція й підвал оновились разом з героєм.
    await expect(page.getByTestId('home-branches').getByTestId('branch-pozniaky')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText('044 334 12 92');
  });

  test('підвал на інших сторінках: помилка на всю ширину блоку, кнопка в межах; порожній — один стовпець', async ({
    page,
  }, testInfo) => {
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/privacy');
    await page.evaluate(() => document.fonts.ready);
    const block = page.getByTestId('footer-branches-error');
    const alert = block.getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити телефони філій.', {
      timeout: 15_000,
    });
    const box = (await alert.boundingBox())!;
    const btn = (await alert.getByRole('button', { name: 'Спробувати ще раз' }).boundingBox())!;
    expect(btn.x).toBeGreaterThanOrEqual(box.x);
    expect(btn.x + btn.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
    expect(box.width, 'на всю ширину блоку філій, а не в одну колонку').toBeGreaterThan(
      testInfo.project.name === 'desktop' ? 600 : 300,
    );
    await expectNoHorizontalScroll(page);
    await page.getByRole('contentinfo').scrollIntoViewIfNeeded();
    // Службовий індикатор next dev («1 Issue»), як у saveScreenshot.
    await page.evaluate(() =>
      document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()),
    );
    await page.getByRole('contentinfo').screenshot({
      path: screenshotPath(testInfo, 'M2', 'footer-error'),
      animations: 'disabled',
    });

    await page.unroute('**/api/branches');
    await page.route('**/api/branches', (route) => route.fulfill(json([])));
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    const footer = page.getByRole('contentinfo');
    await expect(footer).toContainText('Філії скоро з’являться.');
    const text = (await footer.getByText('Філії скоро з’являться.').boundingBox())!;
    const phone = (await footer.getByRole('link', { name: /Записатися телефоном/ }).boundingBox())!;
    expect(phone.y, 'телефон під реченням').toBeGreaterThan(text.y);
    expect(Math.abs(phone.x - text.x)).toBeLessThanOrEqual(2);
    await page.evaluate(() =>
      document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()),
    );
    await footer.screenshot({
      path: screenshotPath(testInfo, 'M2', 'footer-empty'),
      animations: 'disabled',
    });
  });

  test('шапка: «Філії» позначено як поточну сторінку', async ({ page }, testInfo) => {
    await page.goto('/branches');
    if (testInfo.project.name === 'desktop') {
      const link = page
        .getByRole('navigation', { name: 'Основна навігація' })
        .getByRole('link', { name: 'Філії' });
      await expect(link).toHaveAttribute('aria-current', 'page');
    } else {
      // Кнопка оживає після гідратації: повторюємо клік, поки меню не відкриється.
      await expect(async () => {
        await page.getByRole('button', { name: 'Відкрити меню' }).click();
        await expect(page.getByRole('dialog')).toBeVisible({ timeout: 1_000 });
      }).toPass();
      await expect(page.getByRole('dialog').getByRole('link', { name: 'Філії' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(
        page.getByRole('dialog').getByRole('link', { name: 'Послуги і ціни' }),
      ).not.toHaveAttribute('aria-current', 'page');
    }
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
