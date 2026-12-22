import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  bookingShot,
  chooseBranch,
  chooseSlot,
  checkService,
  dbBookings,
  expectFieldBelowHeader,
  expectPrimaryAtFormEnd,
  expectPrimaryOnScreen,
  expectStep,
  fillDetails,
  OLENA,
  plain,
  primary,
} from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';

/**
 * F-02. Основний запис клієнта від головної (M0 → M3 → M6), кроки 1–11, крок 9 — разом з листом філії (M6).
 * Кроки 12–13 (адмінка M5) перевіряє модуль M5.
 */
test.describe('F-02 Основний запис', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-02 AC-M3-01 AC-M3-02 AC-M3-03 AC-M3-07 AC-M3-10 AC-M3-15 AC-M3-17 AC-M6-01 від шапки до сторінки успіху', async ({
    page,
    request,
    readMail,
  }, testInfo) => {
    // 1. «Записатися» в шапці → /booking, майстер на кроці «Філія».
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: 'Записатися' }).click();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByText('Крок 1 з 5')).toBeVisible();

    // 2. Філія.
    await expect(page.getByRole('radio')).toHaveCount(3);
    await expectPrimaryOnScreen(page);
    await chooseBranch(page, 'AutoHex Оболонь');
    await expect(page.getByTestId('branch-option-obolon')).toContainText('Відкрито до 19:00');
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-02-booking-branch');
    await primary(page).click();

    // 3. Послуги: пошук «колодки», дві послуги, панель «Обрано 2…» (AC-M3-10).
    await expectStep(page, 'services', 'Послуги');
    await expectPrimaryOnScreen(page);
    await page.getByLabel('Пошук послуги').fill('колодки');
    await expect(page.getByRole('checkbox')).toHaveCount(3); // огляд + 2 з колодками
    await checkService(page, /Заміна передніх гальмівних колодок/);
    await page.getByLabel('Пошук послуги').fill('');
    await checkService(page, /Заміна моторної оливи/);
    await expect
      .poll(async () => plain(await page.getByTestId('services-summary').innerText()))
      .toBe('Обрано 2: від 1 150 ₴, близько 1 год 15 хв');
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-02-booking-services');
    await primary(page).click();

    // 4. Дата і час: сьогодні (ср) перший слот 11:30 (AC-M3-07); обираємо чт 10:00.
    await expectStep(page, 'time', 'Дата і час');
    await expectPrimaryOnScreen(page);
    await expect(page.getByTestId('day-2027-01-13')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('slot').first()).toHaveText('11:30');
    await chooseSlot(page, '2027-01-14', '10:00');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Оболонь, чт, 14 січня, 10:00',
    );
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-02-booking-slots');
    await primary(page).click();

    // 5. Авто і контакти: «Далі» з порожньою формою → помилки під полями, фокус на «Ім’я», запиту немає (AC-M3-02).
    await expectStep(page, 'details', 'Авто і контакти');
    await expectPrimaryAtFormEnd(page);
    const posts: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url());
    });
    await primary(page).click();
    await expectFieldBelowHeader(page, 'customer-name');
    for (const text of [
      'Вкажіть ім’я',
      'Вкажіть номер телефону',
      'Вкажіть марку авто',
      'Вкажіть модель авто',
      'Потрібна ваша згода на обробку даних',
    ]) {
      await expect(page.getByText(text, { exact: true })).toBeVisible();
    }
    await expect(page.getByLabel('Ім’я')).toHaveAttribute('aria-invalid', 'true');
    expect(posts).toEqual([]);
    await expect(page).toHaveURL(/step=details$/);
    await bookingShot(page, testInfo, 'F-02-booking-errors');

    // 6. Заповнює; телефон після blur — «+380 67 123 45 67» (AC-M3-03).
    await fillDetails(page, OLENA);
    await expect(page.getByLabel('Телефон')).toHaveValue('+380 67 123 45 67');
    await expect(page.getByText('Вкажіть номер телефону')).toHaveCount(0);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-02-booking-details');
    await primary(page).click();

    // 7. Перевірка.
    await expectStep(page, 'review', 'Перевірка');
    await expectPrimaryAtFormEnd(page, 'Підтвердити запис');
    const review = page.getByTestId('booking-review');
    await expect(review).toContainText('AutoHex Оболонь');
    await expect(review).toContainText('чт, 14 січня, 10:00');
    await expect(review).toContainText('Заміна передніх гальмівних колодок');
    await expect(review).toContainText('Заміна моторної оливи і масляного фільтра');
    expect(plain(await review.innerText())).toMatch(/Разом\s+від 1 150 ₴/);
    await expect(review).toContainText('Toyota Corolla, 2016');
    await expect(review).toContainText('Олена');
    await expect(review).toContainText('+380 67 123 45 67');
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-02-booking-review');

    // 8. «Підтвердити запис» → «Надсилаємо…» → 201.
    await page.route('**/api/bookings', async (route) => {
      await new Promise((r) => setTimeout(r, 600));
      await route.continue();
    });
    await primary(page, 'Підтвердити запис').click();
    const sending = page.getByTestId('wizard-bar').getByRole('button', { name: 'Надсилаємо…' });
    await expect(sending).toBeDisabled();
    await expect(sending).toHaveAttribute('aria-busy', 'true');
    await bookingShot(page, testInfo, 'F-02-booking-sending');

    // 10. Сторінка успіху.
    await expect(page).toHaveURL(/\/booking\/success\?token=[\w-]+$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await expect(page.getByTestId('booking-when')).toHaveText('чт, 14 січня, 10:00');
    await expect(page.getByRole('main')).toContainText('просп. Степана Бандери, 15, Київ');
    await expect(page.getByRole('link', { name: 'Маршрут' })).toHaveAttribute(
      'href',
      'https://www.google.com/maps/dir/?api=1&destination=50.4889,30.4987',
    );
    await expect(page.getByRole('link', { name: 'Додати в календар' })).toBeVisible();
    await expect(page.getByRole('main')).toContainText(
      'Адміністратор зателефонує вам протягом 30 хвилин у робочий час для підтвердження',
    );
    expect(await visibleText(page.getByRole('main'))).not.toMatch(TECH_WORDS);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await bookingShot(page, testInfo, 'F-02-booking-success');

    // 9. У БД — одна заявка NEW, сума 1 150, 2 послуги.
    const rows = await dbBookings(request);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      number: 1,
      status: 'NEW',
      branchSlug: 'obolon',
      customerPhone: '+380671234567',
      estimatedUah: 1150,
      startsAt: '2027-01-14T10:00:00+02:00',
    });
    expect(rows[0]?.services).toHaveLength(2);
    // 9. MockMailSender отримав лист на obolon@autohex.local з номером у темі (AC-M6-01); клієнт без email — лише один лист.
    await expect.poll(async () => (await readMail()).length).toBe(1);
    const [mail] = await readMail();
    expect(mail?.to).toBe('obolon@autohex.local');
    expect(mail?.subject).toContain('AH-');
    expect(mail?.subject).toBe('Нова заявка AH-1 · Оболонь · чт 14.01 10:00');

    // 11. Перезавантаження: дані на місці, стан майстра очищено (AC-M3-15).
    await page.reload();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    const stored = await page.evaluate(() => sessionStorage.getItem('autohex-booking'));
    expect(stored === null || !stored.includes('Олена')).toBeTruthy();
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio', { checked: true })).toHaveCount(0);
  });

  test('AC-M3-16 «Додати в календар» завантажує .ics з датою, часом і адресою філії', async ({
    page,
  }) => {
    const { walkToReview } = await import('../helpers/booking');
    await walkToReview(page);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: 'Додати в календар' }).click(),
    ]);
    expect(download.suggestedFilename()).toBe('autohex-AH-1.ics');
    const path = await download.path();
    const { readFile } = await import('node:fs/promises');
    const ics = (await readFile(path, 'utf8')).replace(/\r\n /g, '');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART:20270114T080000Z');
    expect(ics).toContain('LOCATION:просп. Степана Бандери\\, 15\\, Київ');
  });
});
