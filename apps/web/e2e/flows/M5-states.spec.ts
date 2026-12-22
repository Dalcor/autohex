import { adminBookingMessages, apiMessages, changedByOtherMessage } from '@autohex/contracts';
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { adminList, bookingRows, createBooking } from '../helpers/admin';
import { TECH_LEAK, visibleText } from '../helpers/dom';
import { fillSlots } from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

const LIST_API = '**/api/admin/bookings?*';

/** Затримати відповідь API, доки тест не відпустить. */
async function hold(page: Page, pattern: string) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  await page.route(pattern, async (route) => {
    await gate;
    // Після unroute запит міг уже піти далі іншим обробником.
    await route.continue().catch(() => undefined);
  });
  return () => release();
}

const serverError = {
  status: 500,
  contentType: 'application/json',
  body: JSON.stringify({ code: 'INTERNAL', message: 'Error: stack {500}' }),
};

/** Відкрити першу заявку зі списку. */
async function openFirst(page: Page) {
  await page.goto('/admin/bookings');
  await bookingRows(page).first().getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Заявка AH-\d+$/);
}

/** Стани адмінки заявок (скіл ui-states): завантаження, помилки, порожні, конфлікт, мобільна ширина. */
test.describe('M5 Стани адмінки заявок', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('M5 список: скелетон 10 рядків → помилка сервера людською мовою → повтор показує заявки', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await createBooking(request);
    const release = await hold(page, LIST_API);
    await page.goto('/admin/bookings');
    const skeleton = page.getByTestId('bookings-skeleton');
    await expect(skeleton).toBeVisible();
    const rows =
      testInfo.project.name === 'mobile'
        ? skeleton.locator('ul > li')
        : skeleton.locator('tbody tr');
    await expect(rows).toHaveCount(10);
    await saveScreenshot(page, testInfo, 'M5', 'M5-list-loading');
    await page.unroute(LIST_API);
    release();

    await page.route(LIST_API, (route) => route.fulfill(serverError));
    await page.reload();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(adminBookingMessages.listLoadFailed, { timeout: 15_000 });
    expect(await visibleText(alert)).not.toMatch(TECH_LEAK);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M5', 'M5-list-error');

    await page.unroute(LIST_API);
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(bookingRows(page)).toHaveCount(1);
  });

  test('M5 список без мережі → «Немає з’єднання з сервером…»', async ({ adminPage: page }) => {
    await page.goto('/admin/bookings');
    await expect(page.getByText(adminBookingMessages.emptyAll)).toBeVisible();
    await page.route(LIST_API, (route) => route.abort('internetdisconnected'));
    await page
      .getByRole('navigation', { name: 'Статус заявок' })
      .getByRole('link', { name: /^Усі/ })
      .click();
    await expect(page.getByRole('main').getByRole('alert').first()).toContainText(
      apiMessages.network,
      {
        timeout: 15_000,
      },
    );
  });

  test('M5 порожній таб: «Нових заявок немає.» + «Показати всі заявки»', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await fillSlots(request, 'obolon', ['2027-01-14T10:00:00+02:00']);
    const { items } = await adminList(page, '?status=NEW');
    expect(
      (
        await page.request.patch(`/api/admin/bookings/${items[0]?.id}/status`, {
          data: { status: 'CONFIRMED' },
        })
      ).status(),
    ).toBe(200);
    await page.goto('/admin/bookings');
    await expect(page.getByText('Нових заявок немає.')).toBeVisible();
    await saveScreenshot(page, testInfo, 'M5', 'M5-list-empty-tab');
    await page.getByRole('link', { name: 'Показати всі заявки' }).click();
    await expect(page).toHaveURL(/status=all/);
    await expect(bookingRows(page)).toHaveCount(1);
  });

  test('M5 картка: скелетон → помилка з повтором; невідома заявка → «Такої заявки немає»', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await createBooking(request);
    const { items } = await adminList(page);
    const id = items[0]?.id ?? '';
    const pattern = `**/api/admin/bookings/${id}`;
    const release = await hold(page, pattern);
    await page.goto(`/admin/bookings/${id}`);
    await expect(page.getByTestId('booking-skeleton')).toBeVisible();
    await saveScreenshot(page, testInfo, 'M5', 'M5-booking-loading');
    await page.unroute(pattern);
    release();

    await page.route(pattern, (route) => route.fulfill(serverError));
    await page.reload();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(adminBookingMessages.bookingLoadFailed, { timeout: 15_000 });
    expect(await visibleText(alert)).not.toMatch(TECH_LEAK);
    await saveScreenshot(page, testInfo, 'M5', 'M5-booking-error');
    await page.unroute(pattern);
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-1');

    await page.goto('/admin/bookings/no-such-booking');
    await expect(page.getByText(adminBookingMessages.notFound)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'До списку заявок' })).toHaveAttribute(
      'href',
      '/admin/bookings',
    );
    await saveScreenshot(page, testInfo, 'M5', 'M5-booking-not-found');
  });

  test('M5 конфлікт: заявку щойно підтвердив інший адміністратор → «Інший адміністратор уже змінив статус…» і свіжі кнопки', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await createBooking(request);
    await openFirst(page);
    const id = page.url().split('/').pop() ?? '';
    // Інший адміністратор (той самий обліковий запис з іншої вкладки) підтверджує раніше.
    expect(
      (
        await page.request.patch(`/api/admin/bookings/${id}/status`, {
          data: { status: 'CONFIRMED' },
        })
      ).status(),
    ).toBe(200);
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(changedByOtherMessage('CONFIRMED'));
    await expect(page.getByRole('button', { name: 'Взяти в роботу' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Підтвердити' })).toHaveCount(0);
    expect(await visibleText(alert)).not.toMatch(TECH_LEAK);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M5', 'M5-status-conflict');
  });

  test('M5 зміна статусу без мережі → помилка над кнопками з повтором', async ({
    adminPage: page,
    request,
  }) => {
    await createBooking(request);
    await openFirst(page);
    await page.route('**/api/admin/bookings/*/status', (route) =>
      route.abort('internetdisconnected'),
    );
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(apiMessages.network);
    await page.unroute('**/api/admin/bookings/*/status');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Статус змінено: Підтверджена' }),
    ).toBeVisible();
  });

  test('M5 нотатка не зберіглась → текст під полем і «Зберегти ще раз», текст лишається', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await createBooking(request);
    await openFirst(page);
    const id = page.url().split('/').pop() ?? '';
    const pattern = `**/api/admin/bookings/${id}`;
    await page.route(pattern, (route) =>
      route.request().method() === 'PATCH' ? route.fulfill(serverError) : route.continue(),
    );
    const note = page.getByLabel('Нотатка адміністратора');
    await note.fill('Перезвонити після 18:00');
    await expect(page.getByText(adminBookingMessages.noteSaveFailed)).toBeVisible({
      timeout: 5_000,
    });
    await expect(note).toHaveValue('Перезвонити після 18:00');
    // Помилка стоїть на місці підказки, а не під нею (design M5 9).
    await expect(page.getByText('Бачать лише адміністратори. Зберігається сама.')).toHaveCount(0);
    await saveScreenshot(page, testInfo, 'M5', 'M5-note-error');
    await page.unroute(pattern);
    await page.getByRole('button', { name: 'Зберегти ще раз' }).click();
    await expect(page.getByText('Збережено')).toBeVisible();
  });

  test('M5 нотатка: вихід зі сторінки одразу після набору — текст не губиться (reviewer M5 2)', async ({
    adminPage: page,
    request,
  }) => {
    await createBooking(request);
    await openFirst(page);
    const card = page.url();
    await page.getByLabel('Нотатка адміністратора').fill('Клієнт привезе свої колодки');
    await page.getByRole('link', { name: 'Усі заявки' }).click();
    await expect(bookingRows(page)).toHaveCount(1);
    const id = card.split('/').pop() ?? '';
    await expect
      .poll(async () => {
        const res = await page.request.get(`/api/admin/bookings/${id}`);
        return ((await res.json()) as { adminNote: string | null }).adminNote;
      })
      .toBe('Клієнт привезе свої колодки');
    await page.goto(card);
    await expect(page.getByLabel('Нотатка адміністратора')).toHaveValue(
      'Клієнт привезе свої колодки',
    );
  });

  test('AC-M5-09 на 390 px список читається без горизонтальної прокрутки, кнопки статусу ≥ 48 px', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'перевірка мобільної ширини');
    await page.setViewportSize({ width: 390, height: 844 });
    await createBooking(request, {
      name: 'Костянтин-Олександр Вишневецький',
      make: 'Mercedes-Benz',
      model: 'Sprinter 316 CDI довга база',
    });
    await page.goto('/admin/bookings');
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(page.getByTestId('bookings-table')).toBeHidden();
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingRows(page).first().getByRole('link').click();
    for (const name of ['Підтвердити', 'Скасувати']) {
      const box = await page.getByRole('button', { name, exact: true }).boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
    }
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
  });
});
