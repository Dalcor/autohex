import { adminBookingMessages } from '@autohex/contracts';
import { expect, TEST_NOW, test } from '../fixtures';
import { bookingRows, createBooking, statusTab } from '../helpers/admin';
import { saveScreenshot } from '../helpers/screens';

/** F-13. Нова заявка з’являється в адмінці без перезавантаження (наскрізний M3 → M5). */
test.describe('F-13 Автооновлення списку', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-13 AC-M5-02 за 30 с нова заявка з’являється сама, «Нові 1», у вкладці «(1) AutoHex Адмінка»', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    // Годинник під керуванням тесту: інтервал автооновлення (30 с) прокручуємо, а не чекаємо.
    await page.clock.install({ time: new Date(TEST_NOW) });
    await page.setExtraHTTPHeaders({ 'x-test-now': TEST_NOW });

    // 1. Порожньо: «Нові 0», «Заявок ще немає…».
    await page.goto('/admin/bookings');
    await expect(statusTab(page, 'Нові')).toHaveAccessibleName('Нові 0');
    await expect(page.getByText(adminBookingMessages.emptyAll)).toBeVisible();
    // Дія в загальному порожньому стані: перевірити запис очима клієнта (design M5 8).
    const booking = page.getByRole('link', { name: 'Відкрити сторінку запису' });
    await expect(booking).toHaveAttribute('href', '/booking');
    await expect(booking).toHaveAttribute('target', '_blank');
    await expect(page).toHaveTitle('Заявки · AutoHex Адмінка');
    await saveScreenshot(page, testInfo, 'M5', 'F-13-admin-empty');

    // 2. Клієнт записується (через API).
    await createBooking(request);
    await expect(bookingRows(page)).toHaveCount(0);

    // 3. Через 30 с — заявка в списку без перезавантаження.
    await page.clock.fastForward(30_000);
    await expect(bookingRows(page)).toHaveCount(1);
    await expect(bookingRows(page).first()).toContainText('AH-1');
    await expect(statusTab(page, 'Нові')).toHaveAccessibleName('Нові 1');
    await expect(page).toHaveTitle('(1) AutoHex Адмінка');
    await saveScreenshot(page, testInfo, 'M5', 'F-13-admin-new-arrived');
  });
});
