import { apiMessages, authMessages } from '@autohex/contracts';
import type { Page } from '@playwright/test';
import { ADMIN, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/** Форма гідратована: до цього кнопка «Увійти» неактивна, а введене RHF ще не бачить. */
async function openLogin(page: Page, path = '/admin/login'): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('form', { name: 'Вхід в адмінку' })).toHaveAttribute(
    'data-ready',
    'true',
  );
}

async function submit(page: Page, email: string, password: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  const response = page.waitForResponse('**/api/auth/login');
  await page.getByRole('button', { name: 'Увійти' }).click();
  await response;
}

/**
 * F-10. Вхід, помилка входу, вихід (M4). Кожен тест — з чистою базою і скинутими лімітами.
 */
test.describe('F-10 Вхід, помилка входу, вихід', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-10 AC-M4-02 AC-M4-01 AC-M4-05 хибний пароль → помилка; правильний → заявки; «Вийти» і «Назад» → знову вхід', async ({
    page,
    context,
  }, testInfo) => {
    await openLogin(page);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-login');

    // 1. Хибний пароль (AC-M4-02).
    await submit(page, ADMIN.email, 'not-the-password');
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toHaveText(authMessages.invalidCredentials);
    await expect(page.getByLabel('Пароль', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Пароль', { exact: true })).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue(ADMIN.email);
    expect(await visibleText(page.locator('main'))).not.toMatch(TECH_LEAK);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-admin-login-error');

    // 2. Правильний пароль → /admin/bookings (AC-M4-01).
    await page.getByLabel('Пароль', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    await expect(
      page.getByRole('banner').getByText(ADMIN.name, { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    if (testInfo.project.name === 'desktop') {
      await expect(page.getByRole('link', { name: 'Заявки' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    } else {
      // Один розділ — на мобільному таб не дублює заголовок «Заявки» (D-414); видно, хто увійшов.
      await expect(page.getByRole('banner').getByRole('link', { name: 'Заявки' })).toHaveCount(0);
      await expect(page.getByRole('banner')).toContainText(`Увійшли як ${ADMIN.name}`);
    }
    const session = (await context.cookies()).find((c) => c.name === 'ah_session');
    expect(session?.httpOnly).toBe(true);
    expect(session?.sameSite).toBe('Lax');
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-admin-bookings');

    // 3. «Вийти» → вхід; cookie видалено; «Назад» → знову вхід (AC-M4-05).
    await page.getByRole('button', { name: 'Вийти' }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect((await context.cookies()).some((c) => c.name === 'ah_session')).toBe(false);
    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Вхід в адмінку' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Заявки' })).toHaveCount(0);
  });

  test('F-10 AC-M4-03 /admin/bookings без входу → /admin/login?next=%2Fadmin%2Fbookings, після входу — назад', async ({
    page,
  }) => {
    await page.goto('/admin/bookings');
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
    await expect(page.getByRole('form', { name: 'Вхід в адмінку' })).toHaveAttribute(
      'data-ready',
      'true',
    );
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();

    // /admin — розділ за замовчуванням.
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/bookings$/);
  });

  test('F-10 next з параметрами зберігається, а чужа адреса в next не виводить з адмінки', async ({
    page,
  }) => {
    await page.goto('/admin/bookings?status=NEW');
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings%3Fstatus%3DNEW$/);
    await expect(page.getByRole('form', { name: 'Вхід в адмінку' })).toHaveAttribute(
      'data-ready',
      'true',
    );
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/\/admin\/bookings\?status=NEW$/);

    await page.context().clearCookies();
    await openLogin(page, '/admin/login?next=https%3A%2F%2Fevil.example%2Fadmin');
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/localhost:\d+\/admin\/bookings$/);
  });

  test('F-10 AC-M4-06 11-та спроба входу за 15 хв → «Забагато спроб. Спробуйте пізніше.»', async ({
    page,
  }, testInfo) => {
    await openLogin(page);
    for (let i = 1; i <= 10; i++) {
      await submit(page, ADMIN.email, `wrong-${i}`);
      await expect(page.getByRole('main').getByRole('alert')).toHaveText(
        authMessages.invalidCredentials,
      );
    }
    // 11-та — навіть з правильним паролем.
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(apiMessages.rateLimited);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-login-rate-limited');
  });

  test('F-10 порожня форма → помилки під полями і фокус на email; «Показати пароль» показує введене', async ({
    page,
  }, testInfo) => {
    await openLogin(page);
    await page.getByRole('button', { name: 'Увійти' }).click();
    const email = page.getByRole('textbox', { name: 'Email' });
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription(authMessages.emailRequired);
    await expect(page.getByLabel('Пароль', { exact: true })).toHaveAccessibleDescription(
      authMessages.passwordRequired,
    );
    await saveScreenshot(page, testInfo, 'M4', 'F-10-login-validation');

    await email.fill(ADMIN.email);
    const password = page.getByLabel('Пароль', { exact: true });
    await password.fill('admin-local-only');
    const toggle = page.getByRole('button', { name: 'Показати пароль' });
    const box = await toggle.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(48);
    expect(box?.height).toBeGreaterThanOrEqual(48);
    await toggle.click();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(page.getByRole('button', { name: 'Сховати пароль' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await saveScreenshot(page, testInfo, 'M4', 'F-10-login-password-visible');
  });

  test('F-10 відправка: кнопка «Входимо…» (aria-busy); без мережі — «Немає з’єднання…», дані лишаються', async ({
    page,
  }, testInfo) => {
    await openLogin(page);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/login', async (route) => {
      await gate;
      await route.abort('internetdisconnected');
    });
    await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN.email);
    await page.getByLabel('Пароль', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Увійти' }).click();
    const busy = page.getByRole('button', { name: 'Входимо…' });
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(busy).toBeDisabled();
    await saveScreenshot(page, testInfo, 'M4', 'F-10-login-submitting');

    release();
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(apiMessages.network);
    await expect(page.getByLabel('Пароль', { exact: true })).toHaveValue(ADMIN.password);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-login-offline');

    // Мережа повернулась — повтор входить.
    await page.unroute('**/api/auth/login');
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
  });
});
