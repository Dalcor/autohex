import { expect, test } from '../fixtures';
import { bookingRows } from '../helpers/admin';
import { expectStep, fillSlots, primary } from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

const THU_10 = '2027-01-14T10:00:00+02:00';

/** Слоти четверга в майстрі запису клієнта (крок «Дата і час», Оболонь). */
async function thursdaySlots(page: import('@playwright/test').Page) {
  await page.goto('/booking?branch=obolon&service=oil-change');
  await expectStep(page, 'time', 'Дата і час');
  await page.getByTestId('day-2027-01-14').click();
  return page.getByTestId('slot');
}

/** F-12. Скасування звільняє слот (наскрізний M5 → M3). */
test.describe('F-12 Скасування звільняє слот', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-12 AC-M5-07 «Скасувати» з причиною через діалог → «Скасована», 10:00 знову доступний клієнтам', async ({
    adminPage: page,
    browser,
    request,
  }, testInfo) => {
    // 1. Оболонь slotCapacity=2, дві заявки на чт 10:00 → у майстрі 10:00 немає.
    await fillSlots(request, 'obolon', [THU_10], 2);
    const client = await browser.newPage({ viewport: page.viewportSize() ?? undefined });
    await client.clock.setFixedTime(new Date('2027-01-13T09:10:00+02:00'));
    await client.setExtraHTTPHeaders({ 'x-test-now': '2027-01-13T09:10:00+02:00' });
    await expect((await thursdaySlots(client)).filter({ hasText: /^10:00$/ })).toHaveCount(0);

    // 2. А скасовує одну з причиною «Клієнт передумав».
    await page.goto('/admin/bookings');
    await bookingRows(page).first().getByRole('link').click();
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText(/Скасувати заявку AH-\d\?/);
    await expect(dialog.getByRole('button', { name: 'Не скасовувати' })).toBeFocused();
    await dialog.getByLabel(/Причина/).fill('Клієнт передумав');
    await saveScreenshot(page, testInfo, 'M5', 'F-12-cancel-dialog', { fullPage: false });
    await dialog.getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole('status').filter({ hasText: 'Статус змінено: Скасована' }),
    ).toBeVisible();
    const history = page.getByTestId('booking-history').getByRole('listitem');
    await expect(history.last()).toContainText('Скасована');
    await expect(history.last()).toContainText('Причина: Клієнт передумав');
    await expect(page.getByRole('main')).toContainText(
      'Заявку скасовано. Статус більше не змінюється.',
    );
    await saveScreenshot(page, testInfo, 'M5', 'F-12-cancelled');

    // 3. Клієнт знову відкриває четвер → 10:00 доступний.
    const slots = await thursdaySlots(client);
    await expect(slots.filter({ hasText: /^10:00$/ })).toHaveCount(1);
    await expect(primary(client)).toBeVisible();
    await client.close();
  });

  test('F-12 «Не скасовувати» закриває діалог без змін', async ({ adminPage: page, request }) => {
    await fillSlots(request, 'obolon', [THU_10], 1);
    await page.goto('/admin/bookings');
    await bookingRows(page).first().getByRole('link').click();
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Не скасовувати' }).click();
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Підтвердити' })).toBeVisible();
    await expect(page.getByTestId('booking-history').getByRole('listitem')).toHaveCount(1);
  });
});
