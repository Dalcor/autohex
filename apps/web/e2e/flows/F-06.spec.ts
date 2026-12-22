import { expect, test } from '../fixtures';
import { bookingShot, daySlots, expectStep, fillSlots } from '../helpers/booking';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';

/** F-06. Повний день і вихідний (M3, порожній стан). Оболонь: пн–пт 08:00–19:00, сб 09:00–16:00, нд вихідний. */
test.describe('F-06 Повний день і вихідний', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-06 AC-M3-08 чт заповнений — «На цей день місць немає…» і «Обрати пт, 15 січня»; неділя — «вихідний»', async ({
    page,
    request,
  }, testInfo) => {
    // 1. Усі слоти Оболоні на чт заповнені (місткість 2).
    await fillSlots(request, 'obolon', daySlots('2027-01-14', '08:00', '19:00'), 2);
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');

    // 2. Чт у стрічці позначено «немає місць»; обираємо його.
    const thu = page.getByTestId('day-2027-01-14');
    await expect(thu).toContainText('немає місць');
    await thu.click();
    await expect(page.getByTestId('slot')).toHaveCount(0);
    await expect(
      page.getByText('На цей день місць немає. Найближча дата з місцями — пт, 15 січня.'),
    ).toBeVisible();
    const pick = page.getByRole('button', { name: 'Обрати пт, 15 січня' });
    await expect(pick).toBeVisible();
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-06-booking-day-full');

    // 3. Неділя неактивна з підписом «вихідний» (AC-M3-08).
    const sun = page.getByTestId('day-2027-01-17');
    await expect(sun).toBeDisabled();
    await expect(sun).toContainText('вихідний');

    await pick.click();
    await expect(page.getByTestId('day-2027-01-15')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('slot').first()).toHaveText('08:00');
  });

  test('F-06 «Інші дати»: календар до +30 днів, неділі неактивні, вибір дати показує її час', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await page.getByRole('button', { name: 'Інші дати' }).click();
    const calendar = page.getByTestId('other-dates');
    await expect(calendar.getByRole('heading', { name: 'Січень 2027' })).toBeVisible();
    await expect(calendar.getByRole('heading', { name: 'Лютий 2027' })).toBeVisible();
    await expect(calendar.getByRole('button', { name: 'нд, 31 січня, вихідний' })).toBeDisabled();
    // Зони натискання і прокрутка — саме з відкритим календарем (7 колонок на 360 px).
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    const cell = await calendar.getByRole('button', { name: 'пт, 12 лютого' }).boundingBox();
    expect(cell?.width ?? 0).toBeGreaterThanOrEqual(48);
    expect(cell?.height ?? 0).toBeGreaterThanOrEqual(48);
    await bookingShot(page, testInfo, 'F-06-booking-other-dates');
    // 12 лютого — поза стрічкою з 14 днів, але в межах +30.
    await calendar.getByRole('button', { name: 'пт, 12 лютого' }).click();
    await expect(calendar).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 2, name: 'пт, 12 лютого' })).toBeVisible();
    await expect(page.getByTestId('slot').first()).toHaveText('08:00');
  });
});
