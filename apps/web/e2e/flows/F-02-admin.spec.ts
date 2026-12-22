import { ADMIN, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { bookingRows, statusTab } from '../helpers/admin';
import { primary, walkToReview } from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

/**
 * F-02, кроки 12–13 (M4 → M5): клієнт записався через майстер, адміністратор в іншому контексті браузера
 * відкриває /admin/bookings, проходить вхід і бачить заявку першою. Кроки 1–11 — у F-02.spec.ts (M3).
 */
test.describe('F-02 Основний запис — адмінка', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-02 AC-M4-03 AC-M5-01 заявка з сайту — перша в списку адмінки: «Нова», AH-1, час, Оболонь, Олена, телефон', async ({
    page,
    browser,
  }, testInfo) => {
    await walkToReview(page, {
      services: [/Заміна передніх гальмівних колодок/, /Заміна моторної оливи/],
    });
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');

    // 12. Адміністратор в іншому контексті: редірект на вхід, вхід, назад до заявок.
    const admin = await browser.newPage({ viewport: page.viewportSize() ?? undefined });
    await admin.clock.setFixedTime(new Date('2027-01-13T09:12:00+02:00'));
    await admin.goto('/admin/bookings');
    await expect(admin).toHaveURL(/\/admin\/login\?next=%2Fadmin%2Fbookings$/);
    await expect(admin.locator('form[data-ready]')).toBeVisible();
    await admin.getByRole('textbox', { name: 'Email' }).fill(ADMIN.email);
    await admin.getByRole('textbox', { name: 'Пароль' }).fill(ADMIN.password);
    await admin.getByRole('button', { name: 'Увійти' }).click();
    await expect(admin).toHaveURL(/\/admin\/bookings$/);

    // 13. Заявка перша: «Нова», AH-1, «чт 14.01 10:00», Оболонь, Олена, +380 67 123 45 67.
    const first = bookingRows(admin).first();
    await expect(first).toContainText('Нова');
    await expect(first).toContainText('AH-1');
    await expect(first).toContainText('чт 14.01 10:00');
    await expect(first).toContainText('Оболонь');
    await expect(first).toContainText('Олена');
    await expect(first).toContainText('+380 67 123 45 67');
    await expect(statusTab(admin, 'Нові')).toHaveAccessibleName('Нові 1');
    await expect(admin).toHaveTitle('(1) AutoHex Адмінка');
    await expectNoHorizontalScroll(admin);
    expect(await findSmallTapTargets(admin)).toEqual([]);
    await saveScreenshot(admin, testInfo, 'M5', 'F-02-admin-list');
    await admin.close();
  });
});
