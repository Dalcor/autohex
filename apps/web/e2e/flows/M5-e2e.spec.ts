import AxeBuilder from '@axe-core/playwright';
import {
  adminBookingMessages,
  apiMessages,
  changedByOtherMessage,
  finalStatusMessage,
  forbiddenTransitionMessage,
  sameStatusMessage,
} from '@autohex/contracts';
import type { Locator, Page } from '@playwright/test';
import { ADMIN, expect, loginAsAdmin, TEST_NOW, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { adminList, bookingRows, createBooking, statusTab } from '../helpers/admin';
import { TECH_LEAK, TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * Приймальна e2e-перевірка M5 (e2e-tester, коло 1): доповнює F-02/F-11…F-14 і M5-states тим,
 * чого там немає або перевірено поверхово — axe на всіх екранах, період і статус-таби, пошук за ім’ям
 * і номером (зокрема `%`/`_`), усі дозволені й заборонені переходи, конфлікт двох адміністраторів
 * у двох контекстах браузера, нотатка на повільній мережі, справжній offline, вхід з картки.
 */

/** Латиниця в тексті, що бачить адміністратор (помилки — лише українською). */
const LATIN_WORD = /[A-Za-z]{3,}/;

async function seriousAxe(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Екран модуля: без горизонтальної прокрутки, зони ≥ 48, axe без serious/critical. */
async function expectPageQuality(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await expectNoHorizontalScroll(page);
  expect(await findSmallTapTargets(page)).toEqual([]);
  expect(await seriousAxe(page)).toEqual([]);
}

async function expectHumanText(locator: Locator): Promise<void> {
  const text = await visibleText(locator);
  expect(text).not.toMatch(TECH_LEAK);
  expect(text).not.toMatch(LATIN_WORD);
}

/** На телефоні філія і період — за кнопкою «Філія і період» (D-511). */
async function openPanel(page: Page) {
  const toggle = page.getByRole('button', { name: /^Філія і період/ });
  if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) !== 'true') {
    await toggle.click();
  }
}

const FRI_10 = '2027-01-15T10:00:00+02:00';
const MON_12 = '2027-01-18T12:00:00+02:00';

async function bookingId(page: Page, number: string): Promise<string> {
  const { items } = await adminList(page, `?q=${number}`);
  const id = items.find((b) => b.number === number)?.id;
  expect(id, `заявка ${number}`).toBeTruthy();
  return id ?? '';
}

async function patchStatus(page: Page, id: string, status: string) {
  return page.request.patch(`/api/admin/bookings/${id}/status`, { data: { status } });
}

test.describe('M5 e2e-приймання', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-14 період, таби статусів, пошук за ім’ям і номером, `%` і `_` нічого не знаходять; картка → «Усі заявки» зберігає період', async ({
    adminPage: page,
    freezeTime,
    request,
  }, testInfo) => {
    await freezeTime();
    // AH-1 Олена (Оболонь, чт), AH-2 Ігор (Позняки, пт), AH-3 Ганна (Теремки, пн).
    await createBooking(request);
    await createBooking(request, {
      branchSlug: 'pozniaky',
      startsAt: FRI_10,
      name: 'Ігор',
      phone: '050 765 43 21',
      make: 'Skoda',
      model: 'Octavia',
    });
    await createBooking(request, {
      branchSlug: 'teremky',
      startsAt: MON_12,
      name: 'Ганна',
      phone: '063 222 33 44',
    });
    const ah2 = await bookingId(page, 'AH-2');
    expect((await patchStatus(page, ah2, 'CONFIRMED')).status()).toBe(200);

    await page.goto('/admin/bookings');
    // Таб за замовчуванням — «Нові», нові вгорі (sort=-createdAt).
    await expect(statusTab(page, 'Нові')).toHaveAccessibleName('Нові 2');
    await expect(statusTab(page, 'Підтверджені')).toHaveAccessibleName('Підтверджені 1');
    await expect(bookingRows(page)).toHaveCount(2);
    await expect(bookingRows(page).first()).toContainText('AH-3');
    await expect(page).toHaveTitle('(2) AutoHex Адмінка');
    await expectPageQuality(page);

    await statusTab(page, 'Підтверджені').click();
    await expect(page).toHaveURL(/status=CONFIRMED/);
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(bookingRows(page).first()).toContainText('Підтверджена');
    await statusTab(page, 'Усі').click();
    await expect(bookingRows(page)).toHaveCount(3);

    // Період: лише п’ятниця.
    await openPanel(page);
    await page.getByLabel('Візит з').fill('2027-01-15');
    await expect(page).toHaveURL(/from=2027-01-15/);
    await page.getByLabel('по', { exact: true }).fill('2027-01-15');
    await expect(page).toHaveURL(/to=2027-01-15/);
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(bookingRows(page).first()).toContainText('AH-2');
    // Лічильники — за періодом (D-502).
    await expect(statusTab(page, 'Нові')).toHaveAccessibleName('Нові 0');
    await expect(statusTab(page, 'Підтверджені')).toHaveAccessibleName('Підтверджені 1');
    if (testInfo.project.name === 'mobile') {
      await expect(page.getByRole('button', { name: 'Філія і період, обрано: 2' })).toBeVisible();
    }
    await expectPageQuality(page);
    await saveScreenshot(page, testInfo, 'M5', 'M5-e2e-period-filter');

    // Картка → «Усі заявки» повертає той самий період і таб.
    const filtered = page.url();
    await bookingRows(page).first().getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-2');
    await page.getByRole('link', { name: 'Усі заявки' }).click();
    await expect(page).toHaveURL(filtered);
    await expect(bookingRows(page)).toHaveCount(1);
    // «Назад» у браузері — теж той самий список.
    await bookingRows(page).first().getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-2');
    await page.goBack();
    await expect(page).toHaveURL(filtered);
    await expect(bookingRows(page)).toHaveCount(1);

    // Скинути → таб «Нові», без періоду.
    await page.getByRole('link', { name: 'Скинути фільтри' }).click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(bookingRows(page)).toHaveCount(2);
    await statusTab(page, 'Усі').click();

    const search = page.getByRole('searchbox', { name: 'Пошук' });
    // Ім’я без регістру.
    await search.fill('ганна');
    await expect(page).toHaveURL(/q=/);
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(bookingRows(page).first()).toContainText('Ганна');
    // Номер: «AH-2» і «2» … і «ah-2».
    for (const q of ['AH-2', 'ah-2']) {
      await search.fill(q);
      await expect(bookingRows(page)).toHaveCount(1);
      await expect(bookingRows(page).first()).toContainText('AH-2');
    }
    // Телефон частиною з пробілами.
    await search.fill('765 43');
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(bookingRows(page).first()).toContainText('Ігор');
    // `%`, `_` — не шаблони (D-523): нічого не знаходять, а не «усе».
    for (const q of ['%', '_', 'Ол_на', 'О%', '%%%']) {
      await search.fill(q);
      await expect(page.getByText(`${adminBookingMessages.emptyFiltered}.`)).toBeVisible();
      await expect(bookingRows(page)).toHaveCount(0);
    }
    await expectPageQuality(page);
    await page.getByRole('link', { name: 'Скинути фільтри' }).click();
    await expect(search).toHaveValue('');
  });

  test('F-11 мобільна панель «Філія і період», картка, діалог скасування, тост: axe без serious/critical, зони ≥ 48', async ({
    adminPage: page,
    freezeTime,
    request,
  }, testInfo) => {
    await freezeTime();
    await createBooking(request, { comment: 'Стукає підвіска', plate: 'AA1234BB' });
    await page.goto('/admin/bookings');
    await expect(bookingRows(page)).toHaveCount(1);
    // «Нова» помітна: badge у рядку.
    await expect(bookingRows(page).first()).toContainText('Нова');
    await openPanel(page);
    await expect(page.getByRole('combobox', { name: 'Філія' })).toBeVisible();
    await expectPageQuality(page);
    if (testInfo.project.name === 'mobile') {
      await saveScreenshot(page, testInfo, 'M5', 'M5-e2e-filter-panel');
    }

    await bookingRows(page).first().getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-1');
    const main = page.getByRole('main');
    await expect(main).toContainText('AA1234BB');
    await expect(main).toContainText('Стукає підвіска');
    await expect(main).toContainText('Заміна моторної оливи');
    await expect(main).toContainText('₴');
    await expect(page.getByRole('link', { name: 'Зателефонувати' })).toHaveAttribute(
      'href',
      'tel:+380671234567',
    );
    await expectPageQuality(page);

    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    // Фокус повертається на «Скасувати» (як у мобільному меню, AC-M0-…; WCAG 2.4.3) — інакше
    // клавіатурний користувач опиняється на початку сторінки.
    const focused = () =>
      page.evaluate(() => {
        const el = document.activeElement;
        return el
          ? `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 30)}`
          : '';
      });
    expect.soft(await focused(), 'фокус після Escape').toBe('button Скасувати');
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Не скасовувати' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect.soft(await focused(), 'фокус після «Не скасовувати»').toBe('button Скасувати');

    // Лише клавіатурою: Enter на «Скасувати» → діалог, Escape → фокус знову на «Скасувати» (D-525).
    await page.getByRole('button', { name: 'Скасувати', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Не скасовувати' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    expect.soft(await focused(), 'фокус після Escape з клавіатури').toBe('button Скасувати');

    await page.getByRole('button', { name: 'Підтвердити' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Статус змінено' })).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
  });

  test('F-12 фокус після підтвердження скасування: кнопки «Скасувати» більше немає — фокус не губиться на початку сторінки', async ({
    adminPage: page,
    freezeTime,
    request,
  }) => {
    await freezeTime();
    await createBooking(request);
    const id = await bookingId(page, 'AH-1');
    await page.goto(`/admin/bookings/${id}`);
    const cancel = page.getByRole('button', { name: 'Скасувати', exact: true });
    await cancel.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('alertdialog');
    await dialog.getByLabel(/Причина/).fill('Клієнт передумав');
    await dialog.getByRole('button', { name: 'Скасувати заявку' }).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('main')).toContainText('Заявку скасовано');
    const where = await page.evaluate(() => {
      const el = document.activeElement;
      return el && el !== document.body
        ? `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 40)}`
        : 'body';
    });
    // Відкривача більше немає (статус кінцевий) — фокус має лишитися в розділі «Статус», а не на <body>.
    expect(where, 'фокус після підтвердження скасування').not.toBe('body');
    // Фокус — на заголовку «Статус» (D-525, fallbackFocus); видима рамка фокуса не обов'язкова (tabIndex=-1).
    await expect(page.getByRole('heading', { level: 2, name: 'Статус' })).toBeFocused();
    // Tab веде далі по картці (у <main>, після розділу «Статус»), а не в шапку.
    await page.keyboard.press('Tab');
    const next = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const status = document.getElementById('status-title')?.closest('section');
      return {
        inMain: Boolean(el?.closest('main')),
        inHeader: Boolean(el?.closest('header')),
        afterStatus: Boolean(
          el &&
          status &&
          status.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING &&
          !status.contains(el),
        ),
        label: `${el?.tagName.toLowerCase()} ${(el?.getAttribute('aria-label') ?? el?.textContent ?? '').trim().slice(0, 30)}`,
      };
    });
    expect(next.inHeader, `Tab після скасування веде в шапку: ${next.label}`).toBe(false);
    expect(next.inMain, `Tab після скасування — поза карткою: ${next.label}`).toBe(true);
    expect(next.afterStatus, `Tab після скасування — не далі по картці: ${next.label}`).toBe(true);
    // Shift+Tab назад — повертає до розділу перед «Статус» (не на <body>).
    await page.keyboard.press('Shift+Tab');
    expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true);
  });

  test('F-11 усі дозволені переходи в інтерфейсі: «Підтверджена» → скасувати, «В роботі» → скасувати; кнопки — лише наступні статуси', async ({
    adminPage: page,
    freezeTime,
    request,
  }) => {
    await freezeTime();
    await createBooking(request);
    await createBooking(request, { startsAt: FRI_10, name: 'Ігор', phone: '050 765 43 21' });
    const ah1 = await bookingId(page, 'AH-1');
    const ah2 = await bookingId(page, 'AH-2');

    const buttons = page.getByRole('main').getByRole('button', {
      name: /^(Підтвердити|Взяти в роботу|Завершити|Скасувати)$/,
    });

    // NEW: Підтвердити + Скасувати.
    await page.goto(`/admin/bookings/${ah1}`);
    await expect(buttons).toHaveText(['Підтвердити', 'Скасувати']);
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    // CONFIRMED: Взяти в роботу + Скасувати → скасовуємо без причини.
    await expect(buttons).toHaveText(['Взяти в роботу', 'Скасувати']);
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Статус змінено: Скасована' }),
    ).toBeVisible();
    await expect(buttons).toHaveCount(0);
    const history = page.getByTestId('booking-history').getByRole('listitem');
    await expect(history).toHaveCount(3);
    await expect(history.last()).not.toContainText('Причина');

    // IN_PROGRESS: Завершити + Скасувати → скасовуємо з причиною.
    await page.goto(`/admin/bookings/${ah2}`);
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    await expect(buttons).toHaveText(['Взяти в роботу', 'Скасувати']);
    await page.getByRole('button', { name: 'Взяти в роботу' }).click();
    await expect(buttons).toHaveText(['Завершити', 'Скасувати']);
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    await page
      .getByRole('alertdialog')
      .getByLabel(/Причина/)
      .fill('Немає запчастин');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(history.last()).toContainText('Причина: Немає запчастин');
    await expect(history.last()).toContainText(ADMIN.name);

    // Список: обидві — «Скасовані».
    await page.goto('/admin/bookings?status=CANCELLED');
    await expect(bookingRows(page)).toHaveCount(2);
  });

  test('F-11 заборонені переходи — 409 з людським текстом', async ({
    adminPage: page,
    request,
  }) => {
    await createBooking(request);
    const id = await bookingId(page, 'AH-1');
    const cases: [string, number, string][] = [
      ['IN_PROGRESS', 409, forbiddenTransitionMessage('NEW', 'IN_PROGRESS')],
      ['DONE', 409, forbiddenTransitionMessage('NEW', 'DONE')],
      ['NEW', 409, forbiddenTransitionMessage('NEW', 'NEW')],
    ];
    for (const [status, code, message] of cases) {
      const res = await patchStatus(page, id, status);
      expect(res.status(), `NEW → ${status}`).toBe(code);
      const body = (await res.json()) as { message: string };
      expect([message, sameStatusMessage('NEW')]).toContain(body.message);
      expect(body.message).not.toMatch(LATIN_WORD);
    }
    expect((await patchStatus(page, id, 'CONFIRMED')).status()).toBe(200);
    const same = await patchStatus(page, id, 'CONFIRMED');
    expect(same.status()).toBe(409);
    expect(((await same.json()) as { message: string }).message).toBe(
      sameStatusMessage('CONFIRMED'),
    );
    const back = await patchStatus(page, id, 'NEW');
    expect(back.status()).toBe(409);
    const skip = await patchStatus(page, id, 'DONE');
    expect(skip.status()).toBe(409);
    expect(((await skip.json()) as { message: string }).message).toBe(
      forbiddenTransitionMessage('CONFIRMED', 'DONE'),
    );
    expect((await patchStatus(page, id, 'CANCELLED')).status()).toBe(200);
    for (const status of ['NEW', 'CONFIRMED', 'IN_PROGRESS', 'DONE', 'CANCELLED']) {
      const res = await patchStatus(page, id, status);
      expect(res.status(), `CANCELLED → ${status}`).toBe(409);
      expect(((await res.json()) as { message: string }).message).toBe(
        status === 'CANCELLED' ? sameStatusMessage('CANCELLED') : finalStatusMessage('CANCELLED'),
      );
    }
    // Невідомий статус — не 500.
    const junk = await patchStatus(page, id, 'WHATEVER');
    expect(junk.status()).toBeLessThan(500);
  });

  test('F-11 конфлікт двох адміністраторів у двох контекстах браузера: другий бачить людське пояснення і свіжі кнопки', async ({
    adminPage: a,
    browser,
    request,
  }, testInfo) => {
    await createBooking(request);
    const ctxB = await browser.newContext({ viewport: a.viewportSize() ?? undefined });
    const b = await ctxB.newPage();
    await loginAsAdmin(b);
    const id = await bookingId(a, 'AH-1');
    await a.goto(`/admin/bookings/${id}`);
    await b.goto(`/admin/bookings/${id}`);
    await expect(a.getByRole('button', { name: 'Підтвердити' })).toBeVisible();
    await expect(b.getByRole('button', { name: 'Підтвердити' })).toBeVisible();

    await a.getByRole('button', { name: 'Підтвердити' }).click();
    await expect(
      a.getByRole('status').filter({ hasText: 'Статус змінено: Підтверджена' }),
    ).toBeVisible();

    await b.getByRole('button', { name: 'Підтвердити' }).click();
    const alert = b.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(changedByOtherMessage('CONFIRMED'));
    await expectHumanText(alert);
    await expect(b.getByRole('button', { name: 'Взяти в роботу' })).toBeVisible();
    // Історія в B — свіжа (Створено + Підтверджена).
    await expect(b.getByTestId('booking-history').getByRole('listitem')).toHaveCount(2);
    await expectPageQuality(b);
    await saveScreenshot(b, testInfo, 'M5', 'M5-e2e-two-admins-conflict');

    // А завершує роботу, B (зі старою карткою «Підтверджена») пробує скасувати через діалог.
    await a.reload();
    await a.getByRole('button', { name: 'Взяти в роботу' }).click();
    await expect(a.getByRole('button', { name: 'Завершити' })).toBeVisible();
    await a.getByRole('button', { name: 'Завершити' }).click();
    await expect(a.getByRole('main')).toContainText('Заявка виконана');

    await b.getByRole('button', { name: 'Скасувати', exact: true }).click();
    await b.getByRole('alertdialog').getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(b.getByRole('alertdialog')).toHaveCount(0);
    await expect(b.getByRole('main').getByRole('alert')).toContainText(
      changedByOtherMessage('DONE'),
    );
    await expect(b.getByRole('main')).toContainText('Заявка виконана');
    await ctxB.close();
  });

  test('F-11 AC-M5-08 нотатка на повільній мережі: «Зберігаємо…», дописаний під час запиту текст теж зберігається; вихід під час запиту не губить текст', async ({
    adminPage: page,
    request,
  }) => {
    await createBooking(request);
    const id = await bookingId(page, 'AH-1');
    const pattern = `**/api/admin/bookings/${id}`;
    await page.route(pattern, async (route) => {
      if (route.request().method() === 'PATCH') await new Promise((r) => setTimeout(r, 2_000));
      await route.continue().catch(() => undefined);
    });
    const serverNote = async () => {
      const res = await page.request.get(`/api/admin/bookings/${id}`);
      return ((await res.json()) as { adminNote: string | null }).adminNote;
    };

    await page.goto(`/admin/bookings/${id}`);
    const note = page.getByLabel('Нотатка адміністратора');
    await note.fill('Перший рядок');
    await expect(page.getByText('Зберігаємо…')).toBeVisible({ timeout: 3_000 });
    await note.press('End');
    await note.pressSequentially('. Другий', { delay: 10 });
    await expect(page.getByText('Збережено')).toBeVisible({ timeout: 10_000 });
    await expect.poll(serverNote, { timeout: 10_000 }).toBe('Перший рядок. Другий');

    // Вихід, поки запит у дорозі, і з дописаним після нього текстом.
    await note.fill('Третій');
    await expect(page.getByText('Зберігаємо…')).toBeVisible({ timeout: 3_000 });
    await note.press('End');
    await note.pressSequentially(' і четвертий', { delay: 10 });
    await page.getByRole('link', { name: 'Усі заявки' }).click();
    await expect(bookingRows(page)).toHaveCount(1);
    await expect.poll(serverNote, { timeout: 15_000 }).toBe('Третій і четвертий');

    // Порожня нотатка → null.
    await page.unroute(pattern);
    await page.goto(`/admin/bookings/${id}`);
    await expect(note).toHaveValue('Третій і четвертий');
    await note.fill('');
    await expect(page.getByText('Збережено')).toBeVisible({ timeout: 5_000 });
    await expect.poll(serverNote).toBeNull();
  });

  test('M5 справжній offline (context.setOffline): автооновлення списку не ховає заявки, зміна статусу й нотатка — «Немає з’єднання…», після мережі все працює', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await page.clock.install({ time: new Date(TEST_NOW) });
    await page.setExtraHTTPHeaders({ 'x-test-now': TEST_NOW });
    await createBooking(request);
    await page.goto('/admin/bookings');
    await expect(bookingRows(page)).toHaveCount(1);

    await page.context().setOffline(true);
    await page.clock.fastForward(31_000);
    const alert = page.getByRole('main').getByRole('alert').first();
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expectHumanText(alert);
    await expect(bookingRows(page)).toHaveCount(1);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M5', 'M5-e2e-list-offline');
    await page.context().setOffline(false);
    // Мережа повернулась — запит повторюється сам, без кнопки (refetchOnReconnect, D-090).
    await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);

    await bookingRows(page).first().getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-1');
    await page.context().setOffline(true);
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    const statusAlert = page.getByRole('main').getByRole('alert');
    await expect(statusAlert).toContainText(apiMessages.network);
    await expectHumanText(statusAlert);
    await expect(page.getByRole('button', { name: 'Підтвердити' })).toBeEnabled();

    const note = page.getByLabel('Нотатка адміністратора');
    await note.fill('Без мережі');
    await note.blur();
    await expect(page.getByText(apiMessages.network).last()).toBeVisible({ timeout: 5_000 });
    await expect(note).toHaveValue('Без мережі');
    await saveScreenshot(page, testInfo, 'M5', 'M5-e2e-booking-offline');

    await page.context().setOffline(false);
    await page.getByRole('button', { name: 'Зберегти ще раз' }).click();
    await expect(page.getByText('Збережено')).toBeVisible();
    await statusAlert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Статус змінено: Підтверджена' }),
    ).toBeVisible();
  });

  test('M5 500 на списку й картці: тексти без кодів, JSON і англійських слів', async ({
    adminPage: page,
    request,
  }) => {
    await createBooking(request);
    const id = await bookingId(page, 'AH-1');
    const err = {
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'INTERNAL', message: 'Internal Server Error {500}' }),
    };
    await page.route('**/api/admin/bookings?*', (r) => r.fulfill(err));
    await page.goto('/admin/bookings');
    const listAlert = page.getByRole('main').getByRole('alert');
    await expect(listAlert).toContainText(adminBookingMessages.listLoadFailed, { timeout: 15_000 });
    await expectHumanText(listAlert);
    await expectPageQuality(page);
    await page.unroute('**/api/admin/bookings?*');

    await page.goto(`/admin/bookings/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-1');
    await page.route('**/api/admin/bookings/*/status', (r) => r.fulfill(err));
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    const statusAlert = page.getByRole('main').getByRole('alert');
    await expect(statusAlert).toContainText(adminBookingMessages.statusChangeFailed);
    await expectHumanText(statusAlert);
    // Скасування з 500 — помилка в діалозі, діалог лишається.
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(dialog).toContainText(adminBookingMessages.statusChangeFailed);
    // У діалозі є лічильник «0 / 500» — тому без перевірки трицифрових кодів.
    expect(await visibleText(dialog)).not.toMatch(TECH_WORDS);
    expect(await visibleText(dialog)).not.toMatch(LATIN_WORD);
    expect(await seriousAxe(page)).toEqual([]);
  });

  test('F-02 AC-M4-03 без входу картка заявки → вхід з поверненням на ту саму картку', async ({
    browser,
    request,
  }) => {
    await createBooking(request);
    const ctx = await browser.newContext();
    const admin = await ctx.newPage();
    await loginAsAdmin(admin);
    const id = await bookingId(admin, 'AH-1');
    await ctx.clearCookies();

    await admin.goto(`/admin/bookings/${id}?list=status%3Dall`);
    await expect(admin).toHaveURL(/\/admin\/login\?next=/);
    await expect(admin.getByRole('heading', { name: /Заявка/ })).toHaveCount(0);
    await expect(admin.locator('form[data-ready]')).toBeVisible();
    await admin.getByRole('textbox', { name: 'Email' }).fill(ADMIN.email);
    await admin.getByRole('textbox', { name: 'Пароль' }).fill(ADMIN.password);
    await admin.getByRole('button', { name: 'Увійти' }).click();
    await expect(admin).toHaveURL(new RegExp(`/admin/bookings/${id}`));
    await expect(admin.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-1');
    // API без cookie — 401 (і список, і картка, і зміна статусу).
    await ctx.clearCookies();
    expect((await admin.request.get('/api/admin/bookings')).status()).toBe(401);
    expect((await admin.request.get(`/api/admin/bookings/${id}`)).status()).toBe(401);
    expect(
      (
        await admin.request.patch(`/api/admin/bookings/${id}/status`, {
          data: { status: 'CONFIRMED' },
        })
      ).status(),
    ).toBe(401);
    await ctx.close();
  });
});
