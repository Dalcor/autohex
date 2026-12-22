import AxeBuilder from '@axe-core/playwright';
import { apiMessages, authMessages } from '@autohex/contracts';
import type { Page } from '@playwright/test';
import { ADMIN, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * F-10 (M4), перевірки e2e-тестера поверх сценаріїв білдера: неіснуючий email, формат email, клавіатура,
 * axe на всіх станах адмінки, пароль не в URL/консолі, сесія після перезавантаження, офлайн через
 * context.setOffline, збій /auth/me без мережі. Стан тексту помилок — людський (TECH_LEAK + без латиниці).
 */

/** Латинські слова в тексті помилки («email» — зі spec AC-M4-02, «AutoHex» — назва). */
const ENGLISH_WORD = /\b(?!(?:AutoHex|email)\b)[A-Za-z]{3,}\b/;

async function openLogin(page: Page, path = '/admin/login'): Promise<void> {
  await page.goto(path);
  await expect(page.getByRole('form', { name: 'Вхід в адмінку' })).toHaveAttribute(
    'data-ready',
    'true',
  );
  await page.evaluate(() => document.fonts.ready);
}

async function submit(page: Page, email: string, password: string): Promise<void> {
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByLabel('Пароль', { exact: true }).fill(password);
  const response = page.waitForResponse('**/api/auth/login');
  await page.getByRole('button', { name: 'Увійти' }).click();
  await response;
}

async function seriousAxe(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  // Кнопка під курсором після кліку змінює кольори з переходом 150 мс (hover) — axe міряє контраст після нього,
  // інакше під навантаженням ловить проміжний колір (#a9abaa на #5f6163).
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

async function expectHumanError(page: Page, text: string): Promise<void> {
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText(text);
  const t = await visibleText(alert);
  expect(t).not.toMatch(TECH_LEAK);
  expect(t).not.toMatch(ENGLISH_WORD);
  // Компактно: одне-два речення, без простирадла.
  expect(t.length).toBeLessThan(200);
}

test.describe('F-10 e2e: вхід адміністратора очима людини', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-10 AC-M4-02 неіснуючий email → той самий текст і та сама відповідь API, що й хибний пароль', async ({
    page,
  }, testInfo) => {
    await openLogin(page);
    const wrongPass = page.waitForResponse('**/api/auth/login');
    await submit(page, ADMIN.email, 'not-the-password');
    const r1 = await wrongPass;
    await expectHumanError(page, authMessages.invalidCredentials);

    const noUser = page.waitForResponse('**/api/auth/login');
    await submit(page, 'nobody@autohex.local', 'not-the-password');
    const r2 = await noUser;
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      authMessages.invalidCredentials,
    );
    expect(r2.status()).toBe(r1.status());
    expect(await r2.json()).toEqual(await r1.json());
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue('nobody@autohex.local');
    await expect(page.getByLabel('Пароль', { exact: true })).toHaveValue('');
    expect.soft(await seriousAxe(page)).toEqual([]);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-e2e-unknown-email');
  });

  test('F-10 email без @ → підказка формату під полем, запит на сервер не йде; email з пробілами і великими літерами входить', async ({
    page,
  }, testInfo) => {
    await openLogin(page);
    let loginRequests = 0;
    page.on('request', (r) => {
      if (r.url().includes('/api/auth/login')) loginRequests++;
    });
    await page.getByRole('textbox', { name: 'Email' }).fill('admin');
    await page.getByLabel('Пароль', { exact: true }).fill(ADMIN.password);
    await page.getByRole('button', { name: 'Увійти' }).click();
    const email = page.getByRole('textbox', { name: 'Email' });
    await expect(email).toHaveAccessibleDescription(authMessages.emailFormat);
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(email).toBeFocused();
    expect(loginRequests).toBe(0);
    expect.soft(await seriousAxe(page)).toEqual([]);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-e2e-email-format');

    // Телефон може поставити велику літеру й пробіл після автодоповнення.
    await email.fill('  Admin@AutoHex.Local ');
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
  });

  test('F-10 лише клавіатура: Tab по полях і кнопках, Enter входить, «Вийти» досяжна з клавіатури', async ({
    page,
  }) => {
    await openLogin(page);
    await page.getByRole('textbox', { name: 'Email' }).focus();
    await page.keyboard.type(ADMIN.email);
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Пароль', { exact: true })).toBeFocused();
    await page.keyboard.type(ADMIN.password);
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Показати пароль' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Увійти' })).toBeFocused();
    // Enter у полі пароля відправляє форму.
    await page.getByLabel('Пароль', { exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();

    // До «Вийти» доходимо Tab-ом (не більше 10 кроків) і натискаємо Enter.
    const logout = page.getByRole('button', { name: 'Вийти' });
    let reached = false;
    for (let i = 0; i < 10 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await logout.evaluate((el) => el === document.activeElement);
    }
    expect(reached, '«Вийти» досяжна з клавіатури').toBe(true);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test('F-10 пароль не потрапляє в URL, історію і консоль — ні при помилці, ні при вході', async ({
    page,
  }) => {
    const SECRET_WRONG = 'Wrong-Secret-9137';
    const urls: string[] = [];
    const consoleLines: string[] = [];
    page.on('request', (r) => urls.push(r.url()));
    page.on('framenavigated', (f) => urls.push(f.url()));
    page.on('console', (m) => consoleLines.push(m.text()));
    page.on('pageerror', (e) => consoleLines.push(e.message));

    await openLogin(page, '/admin/login?next=%2Fadmin%2Fbookings');
    await submit(page, ADMIN.email, SECRET_WRONG);
    await expect(page.getByRole('main').getByRole('alert')).toHaveText(
      authMessages.invalidCredentials,
    );
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/\/admin\/bookings$/);

    const leaks = [...urls, ...consoleLines].filter(
      (s) => s.includes(SECRET_WRONG) || s.includes(ADMIN.password),
    );
    expect(leaks).toEqual([]);
    // Пароль іде лише в тілі POST.
    expect(urls.some((u) => /password=/i.test(u))).toBe(false);
  });

  test('F-10 сесія переживає перезавантаження і нову вкладку; після виходу нова вкладка веде на вхід', async ({
    page,
    context,
  }) => {
    await openLogin(page);
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page).toHaveURL(/\/admin\/bookings$/);

    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/bookings$/);

    const tab = await context.newPage();
    await tab.goto('/admin');
    await expect(tab).toHaveURL(/\/admin\/bookings$/);
    await expect(tab.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();

    await tab.getByRole('button', { name: 'Вийти' }).click();
    await expect(tab).toHaveURL(/\/admin\/login$/);
    // Перша вкладка після оновлення теж на вході.
    await page.reload();
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
    await tab.close();
  });

  test('F-10 без інтернету (context.setOffline): вхід показує «Немає з’єднання…», після повернення мережі — входить', async ({
    page,
    context,
  }, testInfo) => {
    await openLogin(page);
    await page.getByRole('textbox', { name: 'Email' }).fill(ADMIN.email);
    await page.getByLabel('Пароль', { exact: true }).fill(ADMIN.password);
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expectHumanError(page, apiMessages.network);
    await expect(page.getByRole('textbox', { name: 'Email' })).toHaveValue(ADMIN.email);
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-e2e-login-offline');

    await context.setOffline(false);
    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
  });

  test('F-10 збій /auth/me: 500 і без мережі — людський текст, повтор у блоці, axe чистий', async ({
    adminPage,
    context,
  }, testInfo) => {
    // 500 з технічним тілом.
    await adminPage.route('**/api/auth/me', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Error: boom {stack}' }),
      }),
    );
    await adminPage.goto('/admin/bookings');
    await expectHumanError(adminPage, authMessages.sessionCheckFailed);
    expect.soft(await seriousAxe(adminPage)).toEqual([]);
    expect(await findSmallTapTargets(adminPage)).toEqual([]);
    await adminPage.unroute('**/api/auth/me');

    // Мережа зникла саме на перевірці сесії.
    await adminPage.route('**/api/auth/me', (route) => route.abort('internetdisconnected'));
    await adminPage.reload();
    await expectHumanError(adminPage, apiMessages.network);
    await expectNoHorizontalScroll(adminPage);
    await saveScreenshot(adminPage, testInfo, 'M4', 'F-10-e2e-me-offline');

    await adminPage.unroute('**/api/auth/me');
    await adminPage
      .getByRole('main')
      .getByRole('alert')
      .getByRole('button', { name: 'Спробувати ще раз' })
      .click();
    await expect(adminPage.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();

    // Вихід без інтернету (context.setOffline) — адміністратор лишається, текст людський.
    await context.setOffline(true);
    await adminPage.getByRole('button', { name: 'Вийти' }).click();
    await expectHumanError(adminPage, apiMessages.network);
    await expect(adminPage).toHaveURL(/\/admin\/bookings$/);
    await context.setOffline(false);
  });

  test('F-10 axe без serious/critical: вхід, валідація, ліміт спроб, заявки, «немає доступу», скелетон', async ({
    page,
  }) => {
    const found: Record<string, string[]> = {};
    const axe = async (state: string) => {
      const v = await seriousAxe(page);
      if (v.length) found[state] = v;
    };
    await openLogin(page);
    await axe('/admin/login');

    await page.getByRole('button', { name: 'Увійти' }).click();
    await expect(page.getByRole('textbox', { name: 'Email' })).toBeFocused();
    await axe('валідація');

    for (let i = 1; i <= 10; i++) await submit(page, ADMIN.email, `wrong-${i}`);
    await submit(page, ADMIN.email, 'wrong-11');
    await expectHumanError(page, apiMessages.rateLimited);
    await axe('ліміт спроб');
    expect(await findSmallTapTargets(page)).toEqual([]);

    // Скидаємо ліміти й входимо.
    expect((await page.request.post('/api/__test__/reset')).status()).toBe(204);
    await openLogin(page);
    await submit(page, ADMIN.email, ADMIN.password);
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    await axe('/admin/bookings');

    // Скелетон перевірки сесії.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/me', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/admin/bookings');
    await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'true');
    await axe('скелетон');
    release();
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    await page.unroute('**/api/auth/me');

    // «Немає доступу» для клієнта.
    await page.context().clearCookies();
    expect((await page.request.post('/api/__test__/customer-session')).status()).toBe(201);
    await page.goto('/admin/bookings');
    await expectHumanError(page, authMessages.notAdmin);
    await axe('немає доступу');
    expect(found).toEqual({});
  });

  test('F-10 увійдений адміністратор відкриває /admin/login — форма працює, повторний вхід веде на заявки', async ({
    adminPage,
  }) => {
    await openLogin(adminPage);
    await expectNoHorizontalScroll(adminPage);
    await submit(adminPage, ADMIN.email, ADMIN.password);
    await expect(adminPage).toHaveURL(/\/admin\/bookings$/);
  });

  test('F-10 «Виходимо…» лише на натиснутій кнопці: «Вийти» в шапці і «Спробувати ще раз» після збою; axe на помилці виходу', async ({
    adminPage: page,
  }, testInfo) => {
    await page.goto('/admin/bookings');
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    const banner = page.getByRole('banner');
    const main = page.getByRole('main');

    // 1. Вихід зі збоєм мережі → блок помилки з повтором.
    await page.route('**/api/auth/logout', (route) => route.abort('internetdisconnected'));
    await banner.getByRole('button', { name: 'Вийти' }).click();
    const alert = main.getByRole('alert');
    await expectHumanError(page, apiMessages.network);
    expect.soft(await seriousAxe(page), 'помилка виходу').toEqual([]);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await page.unroute('**/api/auth/logout');

    // 2. Повтор у блоці: «Виходимо…» лише в блоці, шапкова «Вийти» неактивна й без цього тексту.
    let release: () => void = () => undefined;
    let gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/logout', async (route) => {
      await gate;
      await route.abort('internetdisconnected');
    });
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(banner.getByRole('button', { name: 'Вийти' })).toBeDisabled();
    // Що бачить людина, поки йде повтор (знімок до перевірок — щоб був і при падінні).
    await saveScreenshot(page, testInfo, 'M4', 'F-10-e2e-logout-retrying');
    await expect(page.getByText('Виходимо…')).toHaveCount(1);
    await expect(alert).toContainText('Виходимо…');
    await expect(banner).not.toContainText('Виходимо…');
    await expect(banner.getByRole('button', { name: 'Вийти' })).toBeDisabled();
    expect.soft(await seriousAxe(page), 'повтор виходу').toEqual([]);
    release();
    await expectHumanError(page, apiMessages.network);
    await page.unroute('**/api/auth/logout');

    // 3. «Вийти» в шапці: «Виходимо…» лише в шапці, кнопка повтору в блоці — без нього.
    gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/logout', async (route) => {
      await gate;
      await route.continue();
    });
    await banner.getByRole('button', { name: 'Вийти' }).click();
    await expect(page.getByText('Виходимо…')).toHaveCount(1);
    await expect(banner).toContainText('Виходимо…');
    await expect(main).not.toContainText('Виходимо…');
    release();
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test('F-10 повтор виходу: повторний збій лишає блок і фокус на повторі; потім успіх веде на вхід', async ({
    adminPage: page,
    context,
  }, testInfo) => {
    await page.goto('/admin/bookings');
    await expect(page.getByRole('heading', { level: 1, name: 'Заявки' })).toBeVisible();
    const banner = page.getByRole('banner');
    const alert = page.getByRole('main').getByRole('alert');
    const headerLogout = banner.getByRole('button', { name: 'Вийти' });

    // Перший збій.
    await page.route('**/api/auth/logout', (route) => route.abort('internetdisconnected'));
    await headerLogout.click();
    await expectHumanError(page, apiMessages.network);
    await page.unroute('**/api/auth/logout');

    // Повтор → знову збій (сервер 500 з технічним тілом).
    let release: () => void = () => undefined;
    let gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/logout', async (route) => {
      await gate;
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Error: boom {stack}' }),
      });
    });
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    const busy = alert.getByRole('button', { name: 'Виходимо…' });
    await expect(busy).toBeVisible();
    await expect(busy).toHaveAttribute('aria-busy', 'true');
    await expect(busy).toBeDisabled();
    await expect(headerLogout).toBeDisabled();
    await expect(banner).not.toContainText('Виходимо…');
    // Фокус не падає на body, поки йде запит.
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
    release();
    await expectHumanError(page, authMessages.logoutFailed);
    const retry = alert.getByRole('button', { name: 'Спробувати ще раз' });
    await expect(retry).toBeFocused();
    await expect(retry).toBeEnabled();
    await expect(headerLogout).toBeEnabled();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(1);
    expect.soft(await seriousAxe(page), 'повторний збій виходу').toEqual([]);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M4', 'F-10-e2e-logout-failed-again');
    await page.unroute('**/api/auth/logout');

    // Повтор → успіх: «Виходимо…» у блоці, потім вхід, cookie прибрано, «Назад» — знову вхід.
    gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/auth/logout', async (route) => {
      await gate;
      await route.continue();
    });
    await page.keyboard.press('Enter');
    await expect(alert.getByRole('button', { name: 'Виходимо…' })).toBeVisible();
    await expect(page.getByText('Виходимо…')).toHaveCount(1);
    release();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect((await context.cookies()).some((c) => c.name === 'ah_session')).toBe(false);
    await page.goBack();
    await expect(page).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
  });

  test('F-10 лого адмінки: доступне ім’я — видимий текст «AutoHex Адмінка», веде в адмінку', async ({
    adminPage: page,
  }) => {
    await page.goto('/admin/bookings');
    const logo = page
      .getByRole('banner')
      .getByRole('link', { name: 'AutoHex Адмінка', exact: true });
    await expect(logo).toBeVisible();
    await expect(logo).not.toHaveAttribute('aria-label');
    await logo.click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
  });
});
