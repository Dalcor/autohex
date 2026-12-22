import { statusChangedToast } from '@autohex/contracts';
import { ADMIN, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { bookingRows, createBooking } from '../helpers/admin';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/** F-11. Обробка заявки адміністратором від «Нова» до «Виконана» (M5). */
test.describe('F-11 Обробка заявки', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-11 AC-M5-05 AC-M5-06 AC-M5-08 від «Нова» до «Виконана»: нотатка, тост, історія, кнопок більше немає', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    // 1. Підготовка: 1 заявка NEW, як після F-02.
    await createBooking(request, { comment: 'Скрипить спереду при гальмуванні' });

    // 2. А відкриває заявку з списку.
    await page.goto('/admin/bookings');
    await bookingRows(page).first().getByRole('link').click();
    await expect(page).toHaveURL(/\/admin\/bookings\/[^/]+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Заявка AH-1');
    const call = page.getByRole('link', { name: 'Зателефонувати' });
    await expect(call).toHaveAttribute('href', 'tel:+380671234567');
    const main = page.getByRole('main');
    await expect(main).toContainText('Олена');
    await expect(main).toContainText('+380 67 123 45 67');
    await expect(main).toContainText('Toyota Corolla, 2016');
    await expect(main).toContainText('Заміна передніх гальмівних колодок');
    await expect(main).toContainText('чт, 14 січня, 10:00');
    await expect(main).toContainText('AutoHex Оболонь');
    await expect(main).toContainText('Скрипить спереду при гальмуванні');
    const history = page.getByTestId('booking-history').getByRole('listitem');
    await expect(history).toHaveCount(1);
    await expect(history.first()).toContainText('Створено клієнтом');
    await expect(page).toHaveTitle('Заявка AH-1 · AutoHex Адмінка');
    expect(await visibleText(main)).not.toMatch(TECH_WORDS);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M5', 'F-11-admin-booking');

    // 3. Нотатка: пауза 1 с → «Збережено» (AC-M5-08); після перезавантаження — на місці.
    const note = page.getByLabel('Нотатка адміністратора');
    await note.pressSequentially('Клієнт привезе свої колодки', { delay: 20 });
    await expect(page.getByText('Збережено')).toBeVisible({ timeout: 5_000 });
    await saveScreenshot(page, testInfo, 'M5', 'F-11-admin-note-saved');
    await page.reload();
    await expect(page.getByLabel('Нотатка адміністратора')).toHaveValue(
      'Клієнт привезе свої колодки',
    );

    // 4. «Підтвердити» → тост, історія +1 з ім’ям адміністратора (AC-M5-05).
    await page.getByRole('button', { name: 'Підтвердити' }).click();
    const toast = page.getByRole('status').filter({ hasText: statusChangedToast('CONFIRMED') });
    await expect(toast).toBeVisible();
    await expect(history).toHaveCount(2);
    await expect(history.nth(1)).toContainText('Підтверджена');
    await expect(history.nth(1)).toContainText(ADMIN.name);
    await expect(history.nth(1)).toContainText('ср, 13 січня, 09:10');
    await saveScreenshot(page, testInfo, 'M5', 'F-11-admin-booking-confirmed');

    // 5. «Взяти в роботу» → «В роботі», «Завершити» → «Виконана»; кнопок зміни статусу немає (AC-M5-06).
    await page.getByRole('button', { name: 'Взяти в роботу' }).click();
    await expect(history).toHaveCount(3);
    await expect(
      page.getByRole('status').filter({ hasText: 'Статус змінено: В роботі' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Завершити' }).click();
    await expect(history).toHaveCount(4);
    await expect(main).toContainText('Заявка виконана. Статус більше не змінюється.');
    for (const name of ['Підтвердити', 'Взяти в роботу', 'Завершити', 'Скасувати']) {
      await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
    }
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'M5', 'F-11-admin-booking-done');

    const id = page.url().split('/').pop() ?? '';
    const res = await page.request.patch(`/api/admin/bookings/${id}/status`, {
      data: { status: 'CANCELLED' },
    });
    expect(res.status()).toBe(409);
    expect(await res.json()).toEqual({
      code: 'CONFLICT',
      message: 'Заявку зі статусом „Виконана“ не можна змінити.',
    });
  });
});
