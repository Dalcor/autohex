import { apiMessages } from '@autohex/contracts';
import { expect, test } from '../fixtures';
import { TECH_LEAK, TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot, screenshotPath } from '../helpers/screens';

/**
 * F-07. Помилка завантаження даних і 404 (M0).
 * Кроки 1–3 — на /services (M1) і на живому блоці даних вітрини (GET /api/health через той самий QueryView).
 */
test.describe('F-07 Помилка завантаження даних і 404', () => {
  test('F-07 AC-M0-03 500 від API → інлайн-помилка без технічних слів, повтор працює', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/health', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Error: stack at db {500}' }),
      }),
    );
    await page.goto('/design-system');
    const block = page.getByTestId('api-health');
    const alert = block.getByRole('alert');
    await expect(alert).toContainText(apiMessages.loadFailed, { timeout: 15_000 });
    await expect(alert.getByRole('button', { name: 'Спробувати ще раз' })).toBeVisible();

    expect(await visibleText(block)).not.toMatch(TECH_LEAK);
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);
    expect(await page.locator('body').innerHTML()).not.toContain('Error: stack');

    await alert.scrollIntoViewIfNeeded();
    await page.locator('section', { has: block }).screenshot({
      path: screenshotPath(testInfo, 'M0', 'F-07-error-inline'),
      animations: 'disabled',
    });

    await page.unroute('**/api/health');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(block.getByText('Сервер записів')).toBeVisible();
    await expect(block.getByRole('alert')).toHaveCount(0);
  });

  test('F-07 AC-M0-03 /services: 500 від GET /api/services → інлайн-помилка на місці прайсу, повтор показує послуги', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/services', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Error: stack at db {500}' }),
      }),
    );
    await page.goto('/services');
    const catalog = page.getByTestId('services-catalog');
    const alert = catalog.getByRole('alert');
    await expect(alert).toContainText(apiMessages.loadFailed, { timeout: 15_000 });
    await expect(alert.getByRole('button', { name: 'Спробувати ще раз' })).toBeVisible();
    expect(await visibleText(catalog)).not.toMatch(TECH_LEAK);
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);
    expect(await page.locator('body').innerHTML()).not.toContain('Error: stack');
    // Помилка не більша за контент: компактний блок, а не екран.
    expect((await alert.boundingBox())!.height).toBeLessThan(200);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'F-07-services-error');

    await page.unroute('**/api/services');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByRole('heading', { name: 'Розвал-сходження 3D' })).toBeVisible();
    await expect(catalog.getByRole('alert')).toHaveCount(0);
  });

  test('F-07 немає мережі → повідомлення про з’єднання, а не код помилки', async ({ page }) => {
    await page.route('**/api/health', (route) => route.abort('internetdisconnected'));
    await page.goto('/design-system');
    const block = page.getByTestId('api-health');
    await expect(block.getByRole('alert')).toContainText(apiMessages.network, { timeout: 15_000 });
    expect(await visibleText(block)).not.toMatch(TECH_LEAK);
  });

  test('F-07 під час завантаження — скелетон рядків на місці даних', async ({ page }) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/health', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/design-system');
    const block = page.getByTestId('api-health');
    await expect(block.locator('ul[aria-hidden="true"] li')).toHaveCount(2);
    release();
    await expect(block.getByText('Сервер записів')).toBeVisible();
  });

  test('F-07 AC-M0-04 неіснуюча адреса → «Такої сторінки немає», 404, посилання на головну і запис', async ({
    page,
  }, testInfo) => {
    const res = await page.goto('/nema-takoi');
    expect(res?.status()).toBe(404);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Такої сторінки немає');
    await expect(main.getByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/');
    await expect(main.getByRole('link', { name: 'Записатися на ремонт' })).toHaveAttribute(
      'href',
      '/booking',
    );
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_LEAK);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M0', 'F-07-not-found');
  });
});
