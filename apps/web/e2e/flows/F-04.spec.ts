import { expect, test } from '../fixtures';
import {
  bookingShot,
  bookViaApi,
  dbBookings,
  draftOf,
  expectStep,
  fillSlots,
  OLENA,
  primary,
  walkToReview,
} from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';

const THU_10 = '2027-01-14T10:00:00+02:00';

/**
 * F-04. Слот зайняли, поки клієнт заповнював форму (M3, конфлікт). Оболонь: slotCapacity=2 (сид),
 * на чт 10:00 уже 1 заявка; поки клієнт на «Перевірці», інший клієнт займає останнє місце.
 */
test.describe('F-04 Конфлікт слота', () => {
  test.beforeEach(async ({ resetDb, freezeTime, request }) => {
    await resetDb();
    await freezeTime();
    await fillSlots(request, 'obolon', [THU_10], 1);
  });

  test('F-04 AC-M3-06 409 → «Дата і час» з найближчими вільними, дані збережені, далі 10:30 → успіх', async ({
    page,
    request,
  }, testInfo) => {
    // 2. Клієнт доходить до «Перевірки» з чт 10:00.
    await walkToReview(page, { date: '2027-01-14', time: '10:00' });

    // 3. Інший клієнт займає останнє місце напряму через API.
    const other = await bookViaApi(request, { startsAt: THU_10, phone: '+380501112233' });
    expect(other.status()).toBe(201);

    // 4–5. «Підтвердити запис» → 409 → «Дата і час» з повідомленням і підсвіченими 10:30, 11:00.
    await primary(page, 'Підтвердити запис').click();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('slot-notice')).toHaveText(
      'Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:30, 11:00.',
    );
    await expect(page.getByTestId('day-2027-01-14')).toHaveAttribute('aria-pressed', 'true');
    const slots = page.getByTestId('slot');
    await expect(slots.filter({ hasText: /^10:00$/ })).toHaveCount(0);
    await expect(page.locator('[data-testid="slot"][data-suggested]')).toHaveText([
      '10:30',
      '11:00',
    ]);
    // Обраного часу вже немає — «Далі» не пускає далі без нового вибору.
    await expect(page.getByTestId('time-summary')).toHaveCount(0);
    expect(await visibleText(page.locator('main'))).not.toMatch(TECH_WORDS);
    await bookingShot(page, testInfo, 'F-04-booking-conflict');

    // Дані авто й контактів збережені (AC-M3-06).
    const draft = await draftOf(page);
    expect(draft?.details).toMatchObject({
      customer: { name: OLENA.name, phone: '+380 67 123 45 67' },
      car: { make: OLENA.make, model: OLENA.model },
      consent: true,
    });

    // Найближчі вільні — кнопками в самому повідомленні (на мобільному сітка нижче першого екрана).
    const notice = page.getByRole('alert').filter({ has: page.getByTestId('slot-notice') });
    await expect(notice.getByRole('button')).toHaveText(['Обрати 10:30', 'Обрати 11:00']);
    await expect(notice.getByRole('button', { name: 'Обрати 10:30' })).toBeInViewport();

    // 6. Обирає 10:30 кнопкою з повідомлення і завершує запис: деталі вже заповнені — одразу «Далі».
    await notice.getByRole('button', { name: 'Обрати 10:30' }).click();
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Оболонь, чт, 14 січня, 10:30',
    );
    await expect(page.getByTestId('slot-notice')).toHaveCount(0);
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByLabel('Ім’я')).toHaveValue(OLENA.name);
    await expect(page.getByLabel('Модель')).toHaveValue(OLENA.model);
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await expect(page.getByTestId('booking-review')).toContainText('чт, 14 січня, 10:30');
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');

    const rows = await dbBookings(request);
    expect(rows.filter((r) => r.startsAt === THU_10)).toHaveLength(2);
    expect(rows.filter((r) => r.customerName === OLENA.name)).toMatchObject([
      { startsAt: '2027-01-14T10:30:00+02:00', status: 'NEW' },
    ]);
  });

  test('AC-M3-04 дві заявки NEW на чт 10:00 (місткість 2) — 10:00 немає серед доступних', async ({
    page,
    request,
  }) => {
    await fillSlots(request, 'obolon', [THU_10], 1); // разом 2
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await page.getByTestId('day-2027-01-14').click();
    const slots = page.getByTestId('slot');
    await expect(slots.filter({ hasText: /^09:30$/ })).toHaveCount(1);
    await expect(slots.filter({ hasText: /^10:00$/ })).toHaveCount(0);
    await expect(slots.filter({ hasText: /^10:30$/ })).toHaveCount(1);
  });
});
