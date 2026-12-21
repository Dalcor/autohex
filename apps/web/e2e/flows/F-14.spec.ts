import { adminBookingMessages } from '@autohex/contracts';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll } from '../helpers/a11y';
import { bookingRows, createBooking } from '../helpers/admin';
import { fillSlots } from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

/** Час четверга по пів години від 08:00: n-й слот. */
const thu = (n: number) => {
  const m = 8 * 60 + 30 * n;
  return `2027-01-14T${String(Math.floor(m / 60)).padStart(2, '0')}:${m % 60 ? '30' : '00'}:00+02:00`;
};

/** Фільтр філії: на телефоні він за кнопкою «Філія і період». */
async function chooseBranch(page: import('@playwright/test').Page, name: string) {
  const toggle = page.getByRole('button', { name: /^Філія і період/ });
  if (await toggle.isVisible()) {
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  }
  await page.getByRole('combobox', { name: 'Філія' }).click();
  await page.getByRole('option', { name, exact: true }).click();
}

/** F-14. Фільтри, пошук і пагінація (M5). */
test.describe('F-14 Фільтри, пошук і пагінація', () => {
  test.beforeEach(async ({ resetDb, freezeTime, request }) => {
    await resetDb();
    await freezeTime();
    // 1. 45 заявок у 3 філіях: 15 в Оболоні, 15 на Позняках (одна з них — Олена, …4567), 15 на Теремках.
    await fillSlots(
      request,
      'obolon',
      Array.from({ length: 15 }, (_, i) => thu(i)),
    );
    await fillSlots(
      request,
      'teremky',
      Array.from({ length: 15 }, (_, i) => thu(i)),
    );
    await fillSlots(
      request,
      'pozniaky',
      Array.from({ length: 14 }, (_, i) => thu(i)),
    );
    await createBooking(request, { branchSlug: 'pozniaky', startsAt: thu(20) });
  });

  test('F-14 AC-M5-03 AC-M5-04 AC-M5-10 філія в адресі, пошук «4567», 20 на сторінці і «1 2 3», порожній результат', async ({
    adminPage: page,
  }, testInfo) => {
    await page.goto('/admin/bookings');
    await expect(bookingRows(page)).toHaveCount(20);

    // 2. Філія «Позняки» → у адресі branch=pozniaky, у списку лише Позняки (AC-M5-03).
    await chooseBranch(page, 'Позняки');
    await expect(page).toHaveURL(/[?&]branch=pozniaky/);
    await expect(bookingRows(page)).toHaveCount(15);
    for (const row of await bookingRows(page).all()) await expect(row).toContainText('Позняки');
    // Посилання можна переслати: нова вкладка з тією ж адресою показує те саме.
    const shared = await page.context().newPage();
    await shared.goto(page.url());
    await expect(bookingRows(shared)).toHaveCount(15);
    await shared.close();

    // 3. Пошук «4567» → заявка з телефоном …4567 (AC-M5-04).
    await page.getByRole('searchbox', { name: 'Пошук' }).fill('4567');
    await expect(page).toHaveURL(/[?&]q=4567/);
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(bookingRows(page).first()).toContainText('+380 67 123 45 67');
    // Картка і назад «Усі заявки» → той самий список з філією й пошуком (reviewer M5 7, D-520).
    const filtered = page.url();
    await bookingRows(page).first().getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Заявка AH-\d+$/);
    await page.getByRole('link', { name: 'Усі заявки' }).click();
    await expect(page).toHaveURL(filtered);
    await expect(page.getByRole('searchbox', { name: 'Пошук' })).toHaveValue('4567');
    await expect(bookingRows(page)).toHaveCount(1);

    // 4. Скинути фільтри → 20 рядків, «1 2 3», сторінка 3 — 5 рядків (AC-M5-10).
    await page.getByRole('link', { name: 'Скинути фільтри' }).click();
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(page.getByRole('searchbox', { name: 'Пошук' })).toHaveValue('');
    await expect(bookingRows(page)).toHaveCount(20);
    const pages = page.getByRole('navigation', { name: 'Сторінки' });
    await expect(pages.getByRole('link', { name: /^Сторінка \d$/ })).toHaveText(['1', '2', '3']);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M5', 'F-14-admin-filters');
    await pages.getByRole('link', { name: 'Сторінка 3' }).click();
    await expect(page).toHaveURL(/[?&]page=3/);
    await expect(bookingRows(page)).toHaveCount(5);

    // Перехід сторінками зберігає фільтри: таб «Усі» → сторінка 2 лишається на «Усі».
    await page
      .getByRole('navigation', { name: 'Статус заявок' })
      .getByRole('link', { name: /^Усі/ })
      .click();
    await expect(page).toHaveURL(/\?status=all$/);
    await pages.getByRole('link', { name: 'Сторінка 2' }).click();
    await expect(page).toHaveURL(/status=all&page=2/);
    await expect(bookingRows(page)).toHaveCount(20);

    // 5. Фільтр без результатів → «За цими фільтрами заявок немає» + «Скинути фільтри».
    await page.getByRole('searchbox', { name: 'Пошук' }).fill('Неіснуючий');
    await expect(page.getByText(`${adminBookingMessages.emptyFiltered}.`)).toBeVisible();
    // Кнопка скидання одна — у порожньому стані (design M5 1).
    await expect(page.getByRole('link', { name: 'Скинути фільтри' })).toHaveCount(1);
    await saveScreenshot(page, testInfo, 'M5', 'F-14-admin-filtered-empty');
    await page.getByRole('link', { name: 'Скинути фільтри' }).click();
    await expect(bookingRows(page)).toHaveCount(20);

    // Очищення пошуку власною кнопкою 48×48 (design M5 2).
    await page.getByRole('searchbox', { name: 'Пошук' }).fill('4567');
    await expect(bookingRows(page)).toHaveCount(1);
    const clear = page.getByRole('button', { name: 'Очистити пошук' });
    const box = (await clear.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(48);
    expect(box.height).toBeGreaterThanOrEqual(48);
    await clear.click();
    await expect(page.getByRole('searchbox', { name: 'Пошук' })).toHaveValue('');
    await expect(page).toHaveURL(/\/admin\/bookings$/);
    await expect(bookingRows(page)).toHaveCount(20);
  });
});
