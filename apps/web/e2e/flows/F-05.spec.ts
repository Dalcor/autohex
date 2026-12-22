import { apiMessages } from '@autohex/contracts';
import { expect, test } from '../fixtures';
import { bookingShot, dbBookings, OLENA, primary, walkToReview } from '../helpers/booking';
import { TECH_LEAK, visibleText } from '../helpers/dom';

/** F-05. Немає мережі під час відправки (M3, помилка) і подвійне натискання (AC-M3-12). */
test.describe('F-05 Немає мережі під час відправки', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-05 AC-M3-11 AC-M3-12 офлайн: людський текст над кнопкою, дані на місці; повтор → рівно одна заявка', async ({
    page,
    context,
    request,
  }, testInfo) => {
    await walkToReview(page);
    const review = page.getByTestId('booking-review');
    await expect(review).toContainText(OLENA.name);

    await context.setOffline(true);
    await primary(page, 'Підтвердити запис').click();
    const bar = page.getByTestId('wizard-bar');
    await expect(bar.getByRole('alert')).toHaveText(apiMessages.network);
    expect(await visibleText(page.locator('main'))).not.toMatch(TECH_LEAK);
    // Помилка — над кнопкою, кнопка знову активна, зведення (дані) на місці.
    const alertBox = await bar.getByRole('alert').boundingBox();
    const buttonBox = await primary(page, 'Підтвердити запис').boundingBox();
    expect(alertBox && buttonBox && alertBox.y + alertBox.height <= buttonBox.y).toBeTruthy();
    // Кнопка не липка (D-740): помилка зсуває її вниз, але сторінка докручує — обидві у вікні.
    await expect(bar.getByRole('alert')).toBeInViewport({ ratio: 1 });
    await expect(primary(page, 'Підтвердити запис')).toBeInViewport({ ratio: 1 });
    await expect(primary(page, 'Підтвердити запис')).toBeEnabled();
    await expect(review).toContainText(OLENA.name);
    await expect(review).toContainText('+380 67 123 45 67');
    await expect(review).toContainText(`${OLENA.make} ${OLENA.model}`);
    await bookingShot(page, testInfo, 'F-05-booking-offline');

    await context.setOffline(false);
    // Мережа повернулась: запит відправки (мутація) сам не повторюється (D-090) — помилка на місці, заявки немає,
    // доки клієнт не натисне ще раз.
    await page.waitForTimeout(1_500);
    await expect(bar.getByRole('alert')).toHaveText(apiMessages.network);
    expect(await dbBookings(request)).toHaveLength(0);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    expect(await dbBookings(request)).toHaveLength(1);
  });

  test('AC-M3-12 подвійне натискання «Підтвердити запис» — одна заявка', async ({
    page,
    request,
  }, testInfo) => {
    await walkToReview(page);
    // Відповідь API затримуємо, щоб друге натискання точно прийшло під час першого запиту.
    let calls = 0;
    await page.route('**/api/bookings', async (route) => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 600));
      await route.continue();
    });
    await primary(page, 'Підтвердити запис').dblclick();
    await expect(primary(page, /Надсилаємо/)).toBeDisabled();
    await bookingShot(page, testInfo, 'F-05-booking-sending');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    expect(calls).toBe(1);
    expect(await dbBookings(request)).toHaveLength(1);
  });

  test('AC-M3-12 той самий Idempotency-Key двічі — друга відповідь та сама, заявка одна', async ({
    page,
    request,
  }) => {
    await walkToReview(page);
    // Перший запит доходить до сервера, але відповідь «губиться» — клієнт натискає ще раз з тим самим ключем.
    let first = true;
    const keys: string[] = [];
    await page.route('**/api/bookings', async (route) => {
      keys.push(route.request().headers()['idempotency-key'] ?? '');
      if (first) {
        first = false;
        await route.fetch();
        await route.abort('connectionreset');
        return;
      }
      await route.continue();
    });
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('wizard-bar').getByRole('alert')).toHaveText(apiMessages.network);
    expect(await dbBookings(request)).toHaveLength(1);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^[\w-]{16,}$/);
    expect(keys[1]).toBe(keys[0]);
    expect(await dbBookings(request)).toHaveLength(1);
  });
});
