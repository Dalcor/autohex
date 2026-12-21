import { apiMessages } from '@autohex/contracts';
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { TECH_LEAK, TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot, screenshotPath } from '../helpers/screens';
import { categorySection, categoryTabs, expectSectionAtTop } from '../helpers/services';

/**
 * M1: стани /services і блоку «Популярні послуги» (скіл ui-states), навігація табами.
 * Основний сценарій — F-01.spec.ts, помилка 500 на /services — F-07.spec.ts.
 */

/** Тримає відповідь GET /api/services, поки тест не відпустить: видно скелетон. */
async function holdServices(page: Page): Promise<() => void> {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/services', async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

const EMPTY_TEXT = 'Послуги оновлюються. Зателефонуйте: 044 334 12 90';

test.describe('M1 /services — стани', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('завантаження: скелетон 3 категорії × 4 рядки на місці прайсу, потім дані', async ({
    page,
  }, testInfo) => {
    const release = await holdServices(page);
    await page.goto('/services');
    const skeleton = page.getByTestId('services-skeleton');
    await expect(skeleton.locator('ul')).toHaveCount(3);
    await expect(skeleton.locator('li')).toHaveCount(12);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'services-loading', { fullPage: false });
    release();
    await expect(categoryTabs(page)).toBeVisible();
    await expect(skeleton).toHaveCount(0);
  });

  test('порожньо: «Послуги оновлюються. Зателефонуйте: …» і дзвінок головній філії', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/services', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"categories":[]}' }),
    );
    await page.goto('/services');
    const catalog = page.getByTestId('services-catalog');
    await expect(catalog).toContainText(EMPTY_TEXT);
    await expect(catalog.getByRole('link', { name: 'Зателефонувати' })).toHaveAttribute(
      'href',
      'tel:+380443341290',
    );
    await expect(categoryTabs(page)).toHaveCount(0);
    // Примітка про ціни — лише під цінами.
    await expect(page.getByText('Ціни за роботу. Запчастини — за чеком або ваші.')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'services-empty');
  });

  test('немає мережі: «Немає з’єднання…» на місці прайсу, без кодів', async ({ page }) => {
    await page.route('**/api/services', (route) => route.abort('internetdisconnected'));
    await page.goto('/services');
    const alert = page.getByTestId('services-catalog').getByRole('alert');
    await expect(alert).toContainText(apiMessages.network, { timeout: 15_000 });
    expect(await visibleText(alert)).not.toMatch(TECH_LEAK);
  });

  test('успіх: повна сторінка прайсу, без помилок у консолі', async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 160));
    });
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
    await page.goto('/services');
    await expect(categorySection(page, 'Кузов і фарбування')).toBeVisible();
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);
    if (testInfo.project.name === 'desktop') {
      const nav = page.getByRole('navigation', { name: 'Основна навігація' });
      await expect(nav.getByRole('link', { name: 'Послуги і ціни' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await expect(nav.getByRole('link', { name: 'Філії' })).not.toHaveAttribute('aria-current');
    }
    // 360: опис послуги на всю ширину рядка, а не колонкою під назвою (design-r1 №1).
    const row = categorySection(page, 'Кузов і фарбування').getByRole('listitem').first();
    const rowBox = (await row.boundingBox())!;
    const descBox = (await row.locator('p.text-ink-muted').first().boundingBox())!;
    if (testInfo.project.name === 'mobile') {
      expect(descBox.width).toBeGreaterThan(rowBox.width * 0.85);
    }
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'services');
    await saveScreenshot(page, testInfo, 'M1', 'services-first-screen', { fullPage: false });
    expect(errors).toEqual([]);
  });
});

test.describe('M1 /services — таби категорій', () => {
  test('прокрутка вручну підсвічує таб розділу, внизу сторінки — останній', async ({ page }) => {
    await page.goto('/services');
    const tabs = categoryTabs(page);
    await expect(tabs.getByRole('link', { name: 'Діагностика' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await categorySection(page, 'Шини').evaluate((el) => {
      const top = el.getBoundingClientRect().top + window.scrollY - 140;
      window.scrollTo({ top, behavior: 'instant' });
    });
    await expect(tabs.getByRole('link', { name: 'Шини' })).toHaveAttribute('aria-current', 'true');
    await expect(tabs.locator('[aria-current]')).toHaveCount(1);
    // Активний таб видно в стрічці (на мобільному вона гортається вбік).
    await expect(tabs.getByRole('link', { name: 'Шини' })).toBeInViewport({ ratio: 1 });

    await page.evaluate(() =>
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
    );
    await expect(tabs.getByRole('link', { name: 'Кузов і фарбування' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('посилання /services#tires відкриває сторінку на розділі «Шини»', async ({ page }) => {
    await page.goto('/services#tires');
    await expectSectionAtTop(page, 'Шини');
    await expect(categoryTabs(page).getByRole('link', { name: 'Шини' })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('клавіатура: Enter на табі «Електрика» переводить до розділу, фокус видно', async ({
    page,
  }) => {
    await page.goto('/services');
    const tab = categoryTabs(page).getByRole('link', { name: 'Електрика' });
    await tab.focus();
    const outline = await tab.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(tab).toHaveAttribute('aria-current', 'true');
    await expectSectionAtTop(page, 'Електрика');
  });

  test('«Записатися на огляд» під прайсом веде на запис огляду', async ({ page }) => {
    await page.goto('/services');
    await expect(page.getByRole('link', { name: 'Записатися на огляд' })).toHaveAttribute(
      'href',
      '/booking?service=diagnostics-general',
    );
  });
});

test.describe('M1 головна — стани блоку «Популярні послуги»', () => {
  const block = (page: Page) => page.getByTestId('popular-services');
  const section = (page: Page) =>
    page.locator('section', { has: page.getByRole('heading', { name: 'Популярні послуги' }) });
  const shot = async (page: Page, testInfo: Parameters<typeof screenshotPath>[0], name: string) => {
    await page.evaluate(() => document.fonts.ready);
    // Липка шапка інакше лягає на заголовок секції в знімку елемента (design-r1 №6).
    await page.addStyleTag({ content: 'header { position: static !important; }' });
    await section(page).scrollIntoViewIfNeeded();
    await section(page).screenshot({
      path: screenshotPath(testInfo, 'M1', name),
      animations: 'disabled',
    });
  };

  test('завантаження: 6 рядків-скелетонів, потім популярні послуги', async ({ page }, testInfo) => {
    const release = await holdServices(page);
    await page.goto('/');
    await expect(page.getByTestId('popular-skeleton').locator(':scope > div')).toHaveCount(6);
    await shot(page, testInfo, 'home-popular-loading');
    release();
    await expect(block(page).getByRole('link')).toHaveCount(6);
    await shot(page, testInfo, 'home-popular');
  });

  test('помилка: «Не вдалося завантажити ціни…» з повтором; решта головної працює', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/services', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Error: stack {500}' }),
      }),
    );
    await page.goto('/');
    const alert = block(page).getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити ціни. Спробуйте ще раз.', {
      timeout: 15_000,
    });
    expect(await visibleText(block(page))).not.toMatch(TECH_LEAK);
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' }),
    ).toBeVisible();
    await shot(page, testInfo, 'home-popular-error');

    await page.unroute('**/api/services');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(block(page).getByRole('link')).toHaveCount(6);
  });

  test('порожньо: немає популярних → «Послуги оновлюються…» з дзвінком', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/services', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"categories":[]}' }),
    );
    await page.goto('/');
    await expect(block(page)).toContainText(EMPTY_TEXT);
    await expect(block(page).getByRole('link', { name: 'Зателефонувати' })).toHaveAttribute(
      'href',
      'tel:+380443341290',
    );
    await shot(page, testInfo, 'home-popular-empty');
  });
});
