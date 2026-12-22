import AxeBuilder from '@axe-core/playwright';
import {
  TEST_CLIENT_FETCH_HEADER,
  TEST_NOW_HEADER,
  apiMessages,
  branchListSchema,
  type BranchList,
} from '@autohex/contracts';
import type { APIRequestContext, Locator, Page } from '@playwright/test';
import { API_URL, TEST_NOW, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, visibleText } from '../helpers/dom';
import { saveScreenshot, screenshotPath } from '../helpers/screens';

/**
 * M2, e2e-тестер (коло 1): те, чого не покривають F-03.spec.ts і M2-branches.spec.ts, —
 * справжні кліки «Маршрут» і районів героя (нова вкладка з Google Maps), клавіатурна досяжність,
 * axe у кожному стані, справжній offline (context.setOffline) на /branches, у герої і в підвалі,
 * статус «Відкрито/Зачинено» в різні дні тижня, успіх і завантаження підвалу.
 */

/** Зовнішні карти в тестах не відкриваємо по-справжньому: заглушка на google.com. */
async function stubGoogle(page: Page): Promise<void> {
  await page
    .context()
    .route('https://www.google.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Карта</title>' }),
    );
}

async function clientFetchOnly(page: Page): Promise<void> {
  await page.clock.setFixedTime(new Date(TEST_NOW));
  await page.setExtraHTTPHeaders({ [TEST_NOW_HEADER]: TEST_NOW, [TEST_CLIENT_FETCH_HEADER]: '1' });
}

async function seeded(request: APIRequestContext): Promise<BranchList> {
  const res = await request.get(`${API_URL}/branches`, {
    headers: { [TEST_NOW_HEADER]: TEST_NOW },
  });
  return branchListSchema.parse(await res.json());
}

async function expectAxeClean(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious).toEqual([]);
}

/** Текст помилки: без кодів, Error, JSON і без англійських слів. */
async function expectHumanError(alert: Locator): Promise<void> {
  const text = await visibleText(alert);
  expect(text).not.toMatch(TECH_LEAK);
  expect(text, 'англійські слова в тексті помилки').not.toMatch(/[A-Za-z]{2,}/);
}

const fail500 = (page: Page) =>
  page.route('**/api/branches', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'INTERNAL', message: 'Internal Server Error' }),
    }),
  );

test.describe('M2 e2e: успіх, кліки і клавіатура', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-03 /branches: «Маршрут» відкриває Google Maps у новій вкладці, телефон не ламає сторінку, axe', async ({
    page,
    freezeTime,
    request,
  }) => {
    await stubGoogle(page);
    await freezeTime();
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId('branches-list').getByRole('listitem')).toHaveCount(3);
    await expectAxeClean(page);

    for (const b of await seeded(request)) {
      const row = page.getByTestId(`branch-${b.slug}`);
      const popupPromise = page.waitForEvent('popup');
      await row.getByRole('link', { name: 'Маршрут' }).click();
      const popup = await popupPromise;
      await popup.waitForLoadState();
      expect(popup.url()).toBe(
        `https://www.google.com/maps/dir/?api=1&destination=${b.lat},${b.lng}`,
      );
      await popup.close();
      await expect(page).toHaveURL(/\/branches$/);
    }

    // Наведення на «Маршрут»: після завершення переходу кольорів контраст має лишатися достатнім.
    await page.getByTestId('branch-teremky').getByRole('link', { name: 'Маршрут' }).hover();
    await page.waitForTimeout(400);
    await expectAxeClean(page);
    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);

    // Розкритий графік теж без порушень axe.
    const toggle = page
      .getByTestId('branch-pozniaky')
      .getByRole('button', { name: 'Графік на тиждень' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expectAxeClean(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
  });

  test('F-03 /branches клавіатура: Tab доходить до телефону, графіка, «Записатися сюди» і «Маршрут» кожної філії; Enter відкриває графік', async ({
    page,
    freezeTime,
  }) => {
    await freezeTime();
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId('branch-teremky')).toBeVisible();

    const seen: string[] = [];
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      const id = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return '';
        const row = el.closest('[data-testid^="branch-"]')?.getAttribute('data-testid') ?? '';
        return `${row}|${el.getAttribute('href') ?? el.textContent?.trim() ?? ''}`;
      });
      seen.push(id);
      if (id.includes('contentinfo')) break;
    }
    for (const slug of ['obolon', 'pozniaky', 'teremky']) {
      const mine = seen.filter((s) => s.startsWith(`branch-${slug}|`));
      expect(
        mine.some((s) => s.includes('tel:+380')),
        `${slug}: телефон`,
      ).toBe(true);
      expect(
        mine.some((s) => s.includes('Графік на тиждень')),
        `${slug}: графік`,
      ).toBe(true);
      expect(
        mine.some((s) => s.includes(`/booking?branch=${slug}`)),
        `${slug}: запис`,
      ).toBe(true);
      expect(
        mine.some((s) => s.includes('google.com/maps/dir')),
        `${slug}: маршрут`,
      ).toBe(true);
    }

    const toggle = page
      .getByTestId('branch-teremky')
      .getByRole('button', { name: 'Графік на тиждень' });
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('branch-teremky').getByText('Субота')).toBeVisible();
  });

  test('F-03 D-043 кнопка в секції головної — з найближчим часом, веде в майстер з філією і часом', async ({
    page,
    freezeTime,
  }) => {
    await freezeTime();
    await page.goto('/');
    const row = page.getByTestId('home-branches').getByTestId('branch-obolon');
    const link = row.getByRole('link', { name: 'Записатися на 11:30' });
    await expect(link).toHaveAttribute(
      'href',
      '/booking?branch=obolon&slot=2027-01-13T11%3A30%3A00%2B02%3A00',
    );
    await link.click();
    // Філія і час обрані — майстер починає з «Послуги» (AC-M0-09).
    await expect(page).toHaveURL(/\/booking\?step=services$/);
  });

  test('F-09 крок 5 AC-M0-11: клік по району в герої відкриває точку філії на карті в новій вкладці; axe головної', async ({
    page,
    freezeTime,
    request,
  }, testInfo) => {
    await stubGoogle(page);
    await freezeTime();
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const line = page.getByTestId('hero-branches');
    await expect(line).toContainText('3 філії в Києві:');
    await expectAxeClean(page);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);

    for (const b of await seeded(request)) {
      const district = b.name.replace('AutoHex ', '');
      const link = line.getByRole('link', { name: new RegExp(`^${district}:`) });
      const box = (await link.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(48);
      expect(box.width).toBeGreaterThanOrEqual(48);
      const popupPromise = page.waitForEvent('popup');
      await link.click();
      const popup = await popupPromise;
      await popup.waitForLoadState();
      expect(popup.url()).toBe(`https://www.google.com/maps/search/?api=1&query=${b.lat},${b.lng}`);
      await popup.close();
    }
    await saveScreenshot(page, testInfo, 'M2', 'F-09-hero-branches', { fullPage: false });
  });

  test('підвал, успіх: 3 філії зі статусом і tel:-телефонами, зони ≥ 48', async ({
    page,
    freezeTime,
  }, testInfo) => {
    await freezeTime();
    await page.goto('/privacy');
    await page.evaluate(() => document.fonts.ready);
    const footer = page.getByRole('contentinfo');
    const expected = [
      ['Оболонь', '044 334 12 90', 'tel:+380443341290', 'Відкрито до 19:00'],
      ['Позняки', '044 334 12 91', 'tel:+380443341291', 'Відкрито до 20:00'],
      ['Теремки', '044 334 12 92', 'tel:+380443341292', 'Відкрито до 18:00'],
    ] as const;
    for (const [district, phone, href, status] of expected) {
      const item = footer.getByRole('listitem').filter({ hasText: district });
      await expect(item).toContainText(status);
      const link = item.getByRole('link', { name: phone });
      await expect(link).toHaveAttribute('href', href);
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    }
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);
    await footer.scrollIntoViewIfNeeded();
    await page.evaluate(() =>
      document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()),
    );
    await footer.screenshot({
      path: screenshotPath(testInfo, 'M2', 'footer-success'),
      animations: 'disabled',
    });
  });

  test('підвал, завантаження: скелетон без мерехтіння тексту, потім телефони', async ({
    page,
  }, testInfo) => {
    await clientFetchOnly(page);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/branches', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/privacy');
    await page.evaluate(() => document.fonts.ready);
    const footer = page.getByRole('contentinfo');
    await expect(footer.locator('ul[aria-hidden="true"] > li')).toHaveCount(3);
    await expect(footer.getByRole('link', { name: /044 334/ })).toHaveCount(0);
    await footer.scrollIntoViewIfNeeded();
    await page.evaluate(() =>
      document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()),
    );
    await footer.screenshot({
      path: screenshotPath(testInfo, 'M2', 'footer-loading'),
      animations: 'disabled',
    });
    release();
    await expect(footer.getByRole('link', { name: '044 334 12 91' })).toBeVisible();
  });

  test('герой, порожній: «Філії скоро з’являться.» і телефон, зони ≥ 48, axe', async ({
    page,
  }, testInfo) => {
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const hero = page.getByTestId('hero-branches');
    await expect(hero).toContainText('Філії скоро з’являться.');
    await expect(hero.getByRole('link', { name: /Записатися телефоном/ })).toHaveAttribute(
      'href',
      /^tel:\+380/,
    );
    await expect(page.getByTestId('home-branches')).toContainText('Філії скоро з’являться.');
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);
    await saveScreenshot(page, testInfo, 'M2', 'home-empty', { fullPage: false });
  });
});

test.describe('M2 e2e: помилки 500 і справжній offline', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('/branches: 500 → offline → «Немає з’єднання…», зони ≥ 48, axe; мережа повернулась → дані', async ({
    page,
    context,
  }, testInfo) => {
    await clientFetchOnly(page);
    await fail500(page);
    await page.goto('/branches');
    const list = page.getByTestId('branches-list');
    const alert = list.getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити філії.', { timeout: 15_000 });
    await expectHumanError(alert);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);

    await page.unroute('**/api/branches');
    await context.setOffline(true);
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(alert).toContainText(apiMessages.network, { timeout: 15_000 });
    await expect(alert.getByRole('button', { name: 'Спробувати ще раз' })).toBeEnabled();
    await expectHumanError(alert);
    expect((await alert.boundingBox())!.height).toBeLessThan(240);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M2', 'branches-offline');

    await context.setOffline(false);
    // Мережа повернулась — запит повторюється сам, без кнопки (refetchOnReconnect, D-090).
    await expect(list.getByTestId('branch-obolon')).toBeVisible({ timeout: 15_000 });
    await expect(list.getByRole('alert')).toHaveCount(0);
  });

  test('герой: offline → «Немає з’єднання…» з «Оновити» ≥ 48; мережа повернулась → райони', async ({
    page,
    context,
  }, testInfo) => {
    await clientFetchOnly(page);
    await fail500(page);
    await page.goto('/');
    const hero = page.getByTestId('hero-branches');
    await expect(hero).toContainText('Не вдалося завантажити адреси філій.', { timeout: 15_000 });
    await expectHumanError(hero);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);

    await page.unroute('**/api/branches');
    await context.setOffline(true);
    await hero.getByRole('button', { name: 'Оновити' }).click();
    await expect(hero).toContainText(apiMessages.network, { timeout: 15_000 });
    await expect(hero.getByRole('button', { name: 'Оновити' })).toBeEnabled();
    await expectHumanError(hero);
    expect((await hero.boundingBox())!.height).toBeLessThanOrEqual(120);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M2', 'home-offline', { fullPage: false });

    await context.setOffline(false);
    // Мережа повернулась — запит повторюється сам, без кнопки (refetchOnReconnect, D-090).
    await expect(hero).toContainText('3 філії в Києві:', { timeout: 15_000 });
  });

  test('підвал (/privacy): 500 і offline — людський текст, кнопка повтору ≥ 48, axe; мережа повернулась → телефони', async ({
    page,
    context,
  }, testInfo) => {
    await clientFetchOnly(page);
    await fail500(page);
    await page.goto('/privacy');
    const block = page.getByTestId('footer-branches-error');
    const alert = block.getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити телефони філій.', {
      timeout: 15_000,
    });
    await expectHumanError(alert);
    await expectAxeClean(page);

    await page.unroute('**/api/branches');
    await context.setOffline(true);
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(alert).toContainText(apiMessages.network, { timeout: 15_000 });
    await expectHumanError(alert);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectAxeClean(page);
    const footer = page.getByRole('contentinfo');
    await footer.scrollIntoViewIfNeeded();
    await page.evaluate(() =>
      document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()),
    );
    await footer.screenshot({
      path: screenshotPath(testInfo, 'M2', 'footer-offline'),
      animations: 'disabled',
    });

    await context.setOffline(false);
    // Мережа повернулась — запит повторюється сам, без кнопки (refetchOnReconnect, D-090).
    await expect(footer.getByRole('link', { name: '044 334 12 90' })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('/branches: порожній стан без порушень axe', async ({ page }) => {
    await clientFetchOnly(page);
    await page.route('**/api/branches', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
    );
    await page.goto('/branches');
    await expect(page.getByTestId('branches-list')).toContainText('Філії скоро з’являться.');
    await expectAxeClean(page);
  });
});

test.describe('M2 e2e: статус «Відкрито/Зачинено» у різний час (AC-M2-01, AC-M2-02)', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  const cases = [
    {
      title: 'середа 07:00 — ще не відкрились сьогодні',
      at: '2027-01-13T07:00:00+02:00',
      expected: {
        obolon: 'Зачинено, відкриється о 08:00',
        pozniaky: 'Зачинено, відкриється о 09:00',
        teremky: 'Зачинено, відкриється о 08:00',
      },
    },
    {
      title: 'субота 16:00 — Теремки вже зачинені до понеділка',
      at: '2027-01-16T16:00:00+02:00',
      expected: {
        obolon: 'Відкрито до 19:00',
        pozniaky: 'Відкрито до 20:00',
        teremky: 'Зачинено, відкриється в пн о 08:00',
      },
    },
    {
      title: 'неділя 12:00 — Оболонь вихідний, Позняки працюють',
      at: '2027-01-17T12:00:00+02:00',
      expected: {
        obolon: 'Зачинено, відкриється завтра о 08:00',
        pozniaky: 'Відкрито до 20:00',
        teremky: 'Зачинено, відкриється завтра о 08:00',
      },
    },
    {
      title: 'субота 19:30 — Оболонь зачинена через вихідний',
      at: '2027-01-16T19:30:00+02:00',
      expected: {
        obolon: 'Зачинено, відкриється в пн о 08:00',
        pozniaky: 'Відкрито до 20:00',
        teremky: 'Зачинено, відкриється в пн о 08:00',
      },
    },
  ] as const;

  for (const c of cases) {
    test(`F-03 ${c.title}: /branches і підвал показують однаковий статус`, async ({
      page,
      freezeTime,
    }, testInfo) => {
      await freezeTime(c.at);
      await page.goto('/branches');
      await page.evaluate(() => document.fonts.ready);
      const footer = page.getByRole('contentinfo');
      for (const [slug, label] of Object.entries(c.expected)) {
        await expect(page.getByTestId(`branch-${slug}`)).toContainText(label);
      }
      // Підвал на /branches показує ті самі тексти (той самий кеш).
      for (const label of new Set(Object.values(c.expected))) {
        await expect(footer).toContainText(label);
      }
      if (c.at.startsWith('2027-01-17')) {
        const obolon = page.getByTestId('branch-obolon');
        await obolon.getByRole('button', { name: 'Графік на тиждень' }).click();
        await expect(obolon.locator('dt', { hasText: 'сьогодні' })).toContainText('Неділя');
        await saveScreenshot(page, testInfo, 'M2', 'F-03-branches-sunday');
      }
    });
  }
});
