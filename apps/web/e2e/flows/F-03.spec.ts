import { TEST_NOW_HEADER, branchListSchema } from '@autohex/contracts';
import { API_URL, expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  bookingShot,
  chooseSlot,
  checkService,
  dbBookings,
  draftOf,
  expectStep,
  fillDetails,
  OLENA,
  primary,
} from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

const SLOT_1130 = '2027-01-13T11%3A30%3A00%2B02%3A00';

/**
 * F-03. Запис з філії (M2 → M3). Кнопка рядка філії — з найближчим вільним часом («Записатися на 11:30»,
 * D-043); «Записатися сюди» лишається, коли часу немає або він не завантажився.
 */
test.describe('F-03 Запис з філії', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-03 AC-M2-01 AC-M2-03 D-043 /branches: 3 філії з адресою, телефоном, статусом і кнопкою з найближчим часом', async ({
    page,
    freezeTime,
  }, testInfo) => {
    await freezeTime();
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Філії в Києві');

    const rows = page.getByTestId('branches-list').getByRole('listitem');
    await expect(rows).toHaveCount(3);
    const expected = [
      [
        'obolon',
        'AutoHex Оболонь',
        'просп. Степана Бандери, 15',
        '044 334 12 90',
        '+380443341290',
        'Відкрито до 19:00',
      ],
      [
        'pozniaky',
        'AutoHex Позняки',
        'вул. Здолбунівська, 7',
        '044 334 12 91',
        '+380443341291',
        'Відкрито до 20:00',
      ],
      [
        'teremky',
        'AutoHex Теремки',
        'просп. Академіка Глушкова, 40',
        '044 334 12 92',
        '+380443341292',
        'Відкрито до 18:00',
      ],
    ] as const;
    for (const [slug, name, address, phone, e164, status] of expected) {
      const row = page.getByTestId(`branch-${slug}`);
      await expect(row.getByRole('heading', { level: 2 })).toHaveText(name);
      await expect(row).toContainText(address);
      await expect(row).toContainText(status);
      // AC-M2-03: телефон — tel:-посилання з номером у міжнародному форматі.
      await expect(row.getByRole('link', { name: phone })).toHaveAttribute('href', `tel:${e164}`);
      await expect(row.getByRole('link', { name: 'Маршрут' })).toHaveAttribute(
        'href',
        /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=50\.\d+,30\.\d+$/,
      );
      await expect(row.getByRole('link', { name: 'Записатися на 11:30' })).toHaveAttribute(
        'href',
        `/booking?branch=${slug}&slot=${SLOT_1130}`,
      );
    }
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M3', 'F-03-branches');

    // Графік на тиждень — розкривний; сьогодні (середа) виділено.
    const obolon = page.getByTestId('branch-obolon');
    const toggle = obolon.getByRole('button', { name: 'Графік на тиждень' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(obolon.getByText('Неділя')).toBeVisible();
    await expect(obolon.locator('dd').last()).toHaveText('вихідний');
    await expect(obolon.locator('dt', { hasText: 'сьогодні' })).toContainText('Середа');
    await page.waitForTimeout(250); // шеврон довертається (150 мс)
    await saveScreenshot(page, testInfo, 'M2', 'F-03-branches-schedule');
    await toggle.click();
    await expect(obolon.getByText('Неділя')).toBeHidden();

    // Кнопка з часом: майстер одразу на «Послуги», філія і час обрані.
    await page
      .getByTestId('branch-pozniaky')
      .getByRole('link', { name: 'Записатися на 11:30' })
      .click();
    await expectStep(page, 'services', 'Послуги');
    await expect
      .poll(async () => {
        const d = await draftOf(page);
        return [d?.branchSlug, d?.startsAt];
      })
      .toEqual(['pozniaky', '2027-01-13T11:30:00+02:00']);
  });

  test('F-03 AC-M2-04 «Записатися сюди» → /booking?branch=pozniaky → «Послуги» з філією, огляд безкоштовно → успіх', async ({
    page,
    request,
    freezeTime,
  }, testInfo) => {
    await freezeTime();
    // Час Позняків не завантажився — кнопка без часу, «Записатися сюди».
    await page.route('**/api/branches/pozniaky/slots**', (route) =>
      route.fulfill({ status: 500, body: '' }),
    );
    await page.goto('/branches');
    const link = page.getByTestId('branch-pozniaky').getByRole('link', { name: 'Записатися сюди' });
    await expect(link).toHaveAttribute('href', '/booking?branch=pozniaky');
    await expect(
      page.getByTestId('branch-obolon').getByRole('link', { name: 'Записатися на 11:30' }),
    ).toBeVisible();
    await saveScreenshot(page, testInfo, 'M3', 'F-03-branches-no-time');
    await page.unroute('**/api/branches/pozniaky/slots**');

    await link.click();
    await expectStep(page, 'services', 'Послуги');
    await expect.poll(async () => (await draftOf(page))?.branchSlug).toBe('pozniaky');
    // Філія видна в підсумку («Ваш запис» на десктопі / крок «Філія» доступний назад).
    await checkService(page, /^Не знаю, потрібна діагностика/);
    await expect(page.getByTestId('services-summary')).toContainText('безкоштовно');
    await bookingShot(page, testInfo, 'F-03-booking-services');
    await primary(page).click();

    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '12:00');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Позняки, чт, 14 січня, 12:00',
    );
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await fillDetails(page, OLENA);
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await expect(page.getByTestId('booking-review')).toContainText('AutoHex Позняки');
    await primary(page, 'Підтвердити запис').click();

    await expect(page).toHaveURL(/\/booking\/success\?token=/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    const rows = await dbBookings(request);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ branchSlug: 'pozniaky', status: 'NEW' });
  });

  test('F-03 AC-M2-02 середа 19:30: Оболонь «Зачинено, відкриється завтра о 08:00», Позняки ще працюють', async ({
    page,
    freezeTime,
  }, testInfo) => {
    await freezeTime('2027-01-13T19:30:00+02:00');
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId('branch-obolon')).toContainText(
      'Зачинено, відкриється завтра о 08:00',
    );
    await expect(page.getByTestId('branch-pozniaky')).toContainText('Відкрито до 20:00');
    await expect(page.getByTestId('branch-teremky')).toContainText(
      'Зачинено, відкриється завтра о 08:00',
    );
    // Підвал бере той самий статус з API.
    await expect(page.getByRole('contentinfo')).toContainText(
      'Зачинено, відкриється завтра о 08:00',
    );
    await saveScreenshot(page, testInfo, 'M2', 'F-03-branches-evening');
  });

  test('AC-M2-02 API: GET /branches у середу 19:30 — isOpenNow=false і текст для Оболоні', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/branches`, {
      headers: { [TEST_NOW_HEADER]: '2027-01-13T19:30:00+02:00' },
    });
    expect(res.status()).toBe(200);
    const obolon = branchListSchema.parse(await res.json()).find((b) => b.slug === 'obolon');
    expect(obolon).toMatchObject({
      isOpenNow: false,
      todayLabel: 'Зачинено, відкриється завтра о 08:00',
    });
  });

  test('AC-M2-05 API: GET /branches/unknown → 404 NOT_FOUND «Такої філії немає»', async ({
    request,
  }) => {
    const res = await request.get(`${API_URL}/branches/unknown`);
    expect(res.status()).toBe(404);
    expect(await res.json()).toEqual({ code: 'NOT_FOUND', message: 'Такої філії немає' });
    // Через rewrite сайту — те саме.
    const viaWeb = await request.get('/api/branches/unknown');
    expect(viaWeb.status()).toBe(404);
  });
});
