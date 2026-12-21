import { apiMessages, authMessages } from '@autohex/contracts';
import { ADMIN, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * Оболонка адмінки (M4): стани перевірки сесії, фікстура adminPage, вихід з помилкою, чужа роль.
 * Доповнює F-10 станами, яких у flow немає.
 */
test.describe('M4 Оболонка адмінки', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('M4 adminPage: увійдений адміністратор одразу бачить заявки, ім’я і «Вийти»', async ({
    adminPage,
  }) => {
    await adminPage.goto('/admin/bookings');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    await expect(
      adminPage
        .getByRole('banner')
        .getByText(ADMIN.name, { exact: true })
        .filter({ visible: true }),
    ).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'Вийти' })).toBeVisible();
    await expect(adminPage).toHaveTitle('Заявки · AutoHex Адмінка');
  });

  test('M4 перевірка сесії: скелетон, потім вміст; збій API → помилка з повтором', async ({
    adminPage,
  }, testInfo) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await adminPage.route('**/api/auth/me', async (route) => {
      await gate;
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Error: stack {500}' }),
      });
    });
    await adminPage.goto('/admin/bookings');
    const main = adminPage.getByRole('main');
    await expect(main).toHaveAttribute('aria-busy', 'true');
    await expect(main.locator('.animate-pulse')).toHaveCount(2);
    await expect(adminPage.getByRole('heading', { name: 'Заявки' })).toHaveCount(0);
    await saveScreenshot(adminPage, testInfo, 'M4', 'M4-admin-loading');

    release();
    const alert = main.getByRole('alert');
    await expect(alert).toContainText(authMessages.sessionCheckFailed, { timeout: 15_000 });
    // Дія в шапці — повернутися на сайт; кнопки «Вийти» без підтвердженого входу немає.
    await expect(
      adminPage.getByRole('banner').getByRole('link', { name: 'На сайт' }),
    ).toBeVisible();
    expect(await visibleText(main)).not.toMatch(TECH_LEAK);
    await expectNoHorizontalScroll(adminPage);
    await saveScreenshot(adminPage, testInfo, 'M4', 'M4-admin-error');

    await adminPage.unroute('**/api/auth/me');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
  });

  test('M4 сесія скінчилась (cookie є, сесії немає) → вхід з next, недійсна cookie прибрана', async ({
    page,
    context,
    baseURL,
  }) => {
    await context.addCookies([
      { name: 'ah_session', value: 'expired-or-forged', url: baseURL ?? '' },
    ]);
    await page.goto('/admin/bookings');
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
    expect((await context.cookies()).some((c) => c.name === 'ah_session')).toBe(false);
  });

  test('M4 користувач без ролі ADMIN бачить пояснення і може вийти', async ({ page }, testInfo) => {
    expect((await page.request.post('/api/__test__/customer-session')).status()).toBe(201);
    await page.goto('/admin/bookings');
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(authMessages.notAdmin);
    await expect(alert).toContainText('Увійдіть обліковим записом адміністратора.');
    await expect(alert.getByRole('link', { name: 'На сайт' })).toHaveAttribute('href', '/');
    await expect(page.getByRole('heading', { name: 'Заявки' })).toHaveCount(0);
    // Ім’я поточного запису видно на обох ширинах.
    await expect(
      page
        .getByRole('banner')
        .getByText('Олена Тестова', { exact: true })
        .filter({ visible: true }),
    ).toBeVisible();
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M4', 'M4-admin-not-admin');
    // Доступне ім’я лого — видимий текст (WCAG 2.5.3, axe label-content-name-mismatch).
    await expect(page.getByRole('link', { name: 'AutoHex Адмінка', exact: true })).toBeVisible();

    // «Виходимо…» — лише на натиснутій кнопці; «Вийти» в шапці тим часом неактивна, але без цього тексту.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/logout', async (route) => {
      await gate;
      await route.continue();
    });
    await alert.getByRole('button', { name: 'Увійти іншим записом' }).click();
    await expect(alert.getByRole('button', { name: 'Виходимо…' })).toBeVisible();
    const headerLogout = page.getByRole('banner').getByRole('button', { name: 'Вийти' });
    await expect(headerLogout).toBeDisabled();
    await expect(page.getByRole('banner')).not.toContainText('Виходимо…');
    release();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect((await page.context().cookies()).some((c) => c.name === 'ah_session')).toBe(false);
  });

  test('M4 вихід без мережі → «Немає з’єднання…», адміністратор лишається в адмінці', async ({
    adminPage,
  }, testInfo) => {
    await adminPage.goto('/admin/bookings');
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    await adminPage.route('**/api/auth/logout', (route) => route.abort('internetdisconnected'));
    await adminPage.getByRole('button', { name: 'Вийти' }).click();
    const alert = adminPage.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(apiMessages.network);
    await expect(adminPage).toHaveURL(/\/admin\/bookings$/);
    expect(await findSmallTapTargets(adminPage)).toEqual([]);
    await saveScreenshot(adminPage, testInfo, 'M4', 'M4-admin-logout-error');

    // Повтор, що знову не вдався: блок лишається, поки йде запит («Виходимо…»), фокус — на повторі.
    await adminPage.unroute('**/api/auth/logout');
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await adminPage.route('**/api/auth/logout', async (route) => {
      await gate;
      await route.abort('internetdisconnected');
    });
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    const busy = alert.getByRole('button', { name: 'Виходимо…' });
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(alert).toContainText(apiMessages.network);
    release();
    const retry = alert.getByRole('button', { name: 'Спробувати ще раз' });
    await expect(retry).toBeFocused();

    // Повтор виходу — у самому блоці помилки.
    await adminPage.unroute('**/api/auth/logout');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(adminPage).toHaveURL(/\/admin\/login$/);
  });
});
