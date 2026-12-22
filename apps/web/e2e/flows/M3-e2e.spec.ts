import AxeBuilder from '@axe-core/playwright';
import { apiMessages, TEST_NOW_HEADER, type SlotsResponse } from '@autohex/contracts';
import type { BrowserContext, Page, TestInfo } from '@playwright/test';
import { expect, TEST_NOW, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  bookingShot,
  bookViaApi,
  checkService,
  chooseBranch,
  chooseSlot,
  dbBookings,
  draftOf,
  expectStep,
  fillDetails,
  fillSlots,
  OLENA,
  plain,
  primary,
  walkToReview,
  type Details,
} from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * M3 e2e (e2e-tester, коло 1): повні записи з кожного входу (послуги, філії, герой, симптом),
 * «Назад» і перезавантаження без втрати вибору, формати телефону, справжня гонка двох клієнтів
 * за останнє місце, ліміт і дубль без моків, 30 днів без часу, offline на кроках, axe у станах.
 */

const THU_10 = '2027-01-14T10:00:00+02:00';

/** Латинські слова, яких клієнт не має бачити в повідомленнях (марки авто й «Email» — поза перевіркою). */
const LATIN_WORD = /\b[A-Za-z]{3,}\b/;

async function seriousViolations(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300); // перехід кольорів кнопок 150 мс
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Прокрутка, зони ≥ 48 і axe на поточному екрані. */
async function expectPageOk(page: Page) {
  await expectNoHorizontalScroll(page);
  expect(await findSmallTapTargets(page)).toEqual([]);
  expect(await seriousViolations(page)).toEqual([]);
}

/** Текст повідомлення — людський: без Error, кодів, JSON і англійських слів. */
function expectHumanMessage(text: string) {
  expect(text).not.toMatch(TECH_WORDS);
  expect(text).not.toMatch(/\b[45]\d\d\b/);
  expect(text).not.toMatch(LATIN_WORD);
}

async function shot(page: Page, testInfo: TestInfo, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await bookingShot(page, testInfo, name);
}

/** «Авто і контакти» → «Перевірка» → «Підтвердити запис» → сторінка успіху; повертає номер. */
async function finishFromDetails(page: Page, d: Details = OLENA) {
  await expectStep(page, 'details', 'Авто і контакти');
  await fillDetails(page, d);
  await primary(page).click();
  await expectStep(page, 'review', 'Перевірка');
  await primary(page, 'Підтвердити запис').click();
  await expect(page).toHaveURL(/\/booking\/success\?token=[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
  return (await page.getByTestId('booking-number').innerText()).trim();
}

test.describe('M3 e2e: повний запис з кожного входу', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('F-01 /services → «Записатися» на розвал-сходження → філія → час → успіх; у БД саме ця послуга', async ({
    page,
    request,
  }, testInfo) => {
    await page.goto('/services');
    const row = page.getByRole('listitem').filter({ hasText: 'Розвал-сходження 3D' });
    await row.getByRole('link', { name: /Записатися/ }).click();
    await expectStep(page, 'branch', 'Філія');
    await expect
      .poll(async () => (await draftOf(page))?.serviceSlugs)
      .toEqual(['wheel-alignment-3d']);
    await expect(page.getByTestId('wizard-bar')).toContainText('Обрано 1');
    await expect
      .poll(async () => plain(await page.getByTestId('wizard-bar').innerText()))
      .toMatch(/900 ₴/);
    await chooseBranch(page, 'AutoHex Теремки');
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await expect(page.getByRole('checkbox', { name: /^Розвал-сходження 3D/ })).toBeChecked();
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-15', '14:00');
    await primary(page).click();
    const number = await finishFromDetails(page);
    expect(number).toBe('AH-1');
    await expectPageOk(page);
    await shot(page, testInfo, 'e2e-F-01-success');
    const rows = await dbBookings(request);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      branchSlug: 'teremky',
      startsAt: '2027-01-15T14:00:00+02:00',
      estimatedUah: 900,
    });
  });

  test('F-03 /branches «Записатися на 11:30» → «Послуги» з філією і часом → успіх на 11:30', async ({
    page,
    request,
  }) => {
    await page.goto('/branches');
    const link = page.getByTestId('branch-pozniaky').getByRole('link', {
      name: 'Записатися на 11:30',
    });
    await expect(link).toBeVisible();
    await link.click();
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /^Заміна моторної оливи/);
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Позняки, ср, 13 січня, 11:30',
    );
    await primary(page).click();
    await finishFromDetails(page);
    await expect(page.getByTestId('booking-when')).toHaveText('ср, 13 січня, 11:30');
    const rows = await dbBookings(request);
    expect(rows[0]).toMatchObject({
      branchSlug: 'pozniaky',
      startsAt: '2027-01-13T11:30:00+02:00',
    });
  });

  test('F-03 секція «Філії» на головній: кнопка з часом → майстер → успіх', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    const link = page
      .getByTestId('home-branches')
      .getByTestId('branch-teremky')
      .getByRole('link', { name: /^Записатися на / });
    await expect(link).toBeVisible();
    await link.click();
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /^Заміна передніх гальмівних колодок/);
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await primary(page).click();
    await finishFromDetails(page);
    const rows = await dbBookings(request);
    expect(rows[0]).toMatchObject({ branchSlug: 'teremky', startsAt: '2027-01-13T11:30:00+02:00' });
  });

  test('F-09 табло героя «Оболонь — сьогодні, 11:30» → увесь майстер → успіх на 11:30', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    await page
      .getByTestId('hero-slots')
      .getByRole('link', { name: /^Оболонь/ })
      .click();
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /^Заміна моторної оливи/);
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('day-2027-01-13')).toHaveAttribute('aria-pressed', 'true');
    await primary(page).click();
    await finishFromDetails(page);
    const rows = await dbBookings(request);
    expect(rows[0]).toMatchObject({ branchSlug: 'obolon', startsAt: '2027-01-13T11:30:00+02:00' });
  });

  test('F-09 «Запис за хвилину» → «Обрати час» → успіх; у БД дві послуги і 1 150 ₴', async ({
    page,
    request,
  }) => {
    await page.goto('/#book');
    const form = page.getByRole('form', { name: 'Запис за хвилину' });
    await form.getByText('Позняки', { exact: true }).click();
    await form.getByText('Гальмівні колодки').click();
    await form.getByText('Заміна оливи').click();
    await form.getByRole('link', { name: 'Обрати час' }).click();
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '09:00');
    await primary(page).click();
    await finishFromDetails(page);
    const rows = await dbBookings(request);
    expect(rows[0]).toMatchObject({ branchSlug: 'pozniaky', estimatedUah: 1150 });
    expect(rows[0]?.services).toHaveLength(2);
  });

  test('F-09 симптом «Горить Check Engine» → філія → … → успіх; коментар заявки — симптом', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    await page.getByRole('main').getByRole('link', { name: 'Горить Check Engine' }).click();
    await expectStep(page, 'branch', 'Філія');
    await chooseBranch(page, 'AutoHex Оболонь');
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '10:00');
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByLabel(/Що відбувається з авто/)).toHaveValue('Горить Check Engine');
    await finishFromDetails(page);
    const rows = await dbBookings(request);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ estimatedUah: 0 });
    expect(JSON.stringify(rows[0])).toContain('Горить Check Engine');
  });
});

test.describe('M3 e2e: «Назад», перезавантаження, валідація', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('«Назад» з «Перевірки» до «Філії» і знову вперед — жоден вибір не губиться; кнопка «Назад» браузера теж', async ({
    page,
  }) => {
    await walkToReview(page, {
      branch: 'AutoHex Позняки',
      services: [/^Заміна передніх гальмівних колодок/, /^Заміна моторної оливи/],
      date: '2027-01-15',
      time: '12:30',
    });
    const back = () => page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' });
    await back().click();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByLabel('Ім’я')).toHaveValue(OLENA.name);
    await expect(page.getByLabel('Телефон')).toHaveValue('+380 67 123 45 67');
    await expect(page.getByLabel('Модель')).toHaveValue(OLENA.model);
    await expect(page.getByLabel(/Рік випуску/)).toHaveValue('2016');
    await expect(page.getByRole('combobox', { name: 'Марка' })).toContainText('Toyota');
    await expect(page.getByRole('checkbox', { name: /Погоджуюся/ })).toBeChecked();
    await back().click();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Позняки, пт, 15 січня, 12:30',
    );
    await expect(page.getByTestId('day-2027-01-15')).toHaveAttribute('aria-pressed', 'true');
    await back().click();
    await expectStep(page, 'services', 'Послуги');
    await expect(page.getByRole('checkbox', { name: /^Заміна передніх гальмівних/ })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: /^Заміна моторної оливи/ })).toBeChecked();
    await back().click();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio', { name: /AutoHex Позняки/ })).toBeChecked();

    // Уперед «Далі» × 4 без змін — знову «Перевірка» з тими самими даними.
    for (const step of ['services', 'time', 'details', 'review']) {
      await primary(page).click();
      await expect(page).toHaveURL(new RegExp(`step=${step}$`));
    }
    const review = page.getByTestId('booking-review');
    await expect(review).toContainText('AutoHex Позняки');
    await expect(review).toContainText('пт, 15 січня, 12:30');
    await expect(review).toContainText(OLENA.name);

    // Кнопка «Назад» браузера — на попередній крок, дані на місці.
    await page.goBack();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByLabel('Ім’я')).toHaveValue(OLENA.name);
    await page.goBack();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Позняки, пт, 15 січня, 12:30',
    );
  });

  test('зміна філії після вибору часу скидає час (слот іншої філії не переноситься мовчки)', async ({
    page,
  }) => {
    await walkToReview(page, { branch: 'AutoHex Оболонь', date: '2027-01-14', time: '10:00' });
    for (let i = 0; i < 4; i++)
      await page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
    await expectStep(page, 'branch', 'Філія');
    await chooseBranch(page, 'AutoHex Теремки');
    await primary(page).click();
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    const summary = page.getByTestId('wizard-bar');
    await expect(summary).toContainText('AutoHex Теремки');
    // Якщо час лишився — він має бути показаний саме для Теремків і бути в їхній сітці.
    const timeSummary = page.getByTestId('time-summary');
    if (await timeSummary.count()) {
      await expect(timeSummary).toHaveText('AutoHex Теремки, чт, 14 січня, 10:00');
      await expect(page.locator('[data-testid="slot"][aria-pressed="true"]')).toHaveText('10:00');
    }
  });

  test('перезавантаження на «Авто і контакти» з частково заповненою формою і на «Перевірці» — дані на місці', async ({
    page,
  }) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '10:00');
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await page.getByLabel('Ім’я').fill('Олена');
    const phone = page.getByLabel('Телефон');
    await phone.fill('0671234567');
    await phone.blur();
    await page.getByLabel('Модель').fill('Corolla');
    await page.reload();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByLabel('Ім’я')).toHaveValue('Олена');
    await expect(page.getByLabel('Телефон')).toHaveValue('+380 67 123 45 67');
    await expect(page.getByLabel('Модель')).toHaveValue('Corolla');
    await fillDetails(page, OLENA);
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await page.reload();
    await expectStep(page, 'review', 'Перевірка');
    const review = page.getByTestId('booking-review');
    await expect(review).toContainText('чт, 14 січня, 10:00');
    await expect(review).toContainText('Toyota Corolla, 2016');
    await expect(review).toContainText('+380 67 123 45 67');
  });

  const PHONES_OK: [string, string][] = [
    ['067 123 45 67', '+380 67 123 45 67'],
    ['0671234567', '+380 67 123 45 67'],
    ['+380671234567', '+380 67 123 45 67'],
    ['380671234567', '+380 67 123 45 67'],
    ['+38 (067) 123-45-67', '+380 67 123 45 67'],
    ['67 123 45 67', '+380 67 123 45 67'],
  ];
  const PHONES_BAD = ['12345', '067 123 45', '+1 202 555 0123', 'телефон', '8067123456789'];

  test('AC-M3-03 телефон у різних форматах: після blur — «+380 XX XXX XX XX», хибні — помилка під полем, без запиту', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '10:00');
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    const phone = page.getByLabel('Телефон');
    for (const [raw, shown] of PHONES_OK) {
      await phone.fill(raw);
      await phone.blur();
      await expect(phone, raw).toHaveValue(shown);
      await expect(phone, raw).not.toHaveAttribute('aria-invalid', 'true');
    }
    const posts: string[] = [];
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/api/')) posts.push(r.url());
    });
    for (const raw of PHONES_BAD) {
      await phone.fill(raw);
      await phone.blur();
      await expect(phone, raw).toHaveAttribute('aria-invalid', 'true');
      await expect(phone, raw).toHaveAccessibleDescription(
        /Вкажіть номер у форматі \+380 XX XXX XX XX/,
      );
    }
    await fillDetails(page, { ...OLENA, phone: '12345' });
    await primary(page).click();
    await expect(phone).toBeFocused();
    await expectStep(page, 'details', 'Авто і контакти');
    expect(posts).toEqual([]);
    // Помилка — під полем телефону (а не десь угорі).
    const err = page.getByText('Вкажіть номер у форматі +380 XX XXX XX XX');
    const errBox = await err.boundingBox();
    const fieldBox = await phone.boundingBox();
    expect(errBox && fieldBox && errBox.y >= fieldBox.y + fieldBox.height - 1).toBeTruthy();
    await expectPageOk(page);
    await shot(page, testInfo, 'e2e-booking-phone-error');
  });

  test('AC-M3-02 інші поля: email, рік 1979 і 2029, держномер, «Інша» марка — помилки під полями, фокус на першому', async ({
    page,
  }) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '10:00');
    await primary(page).click();
    await fillDetails(page, OLENA);
    await page.getByLabel(/^Email/).fill('olena@');
    await page.getByLabel(/Рік випуску/).fill('1979');
    await primary(page).click();
    await expect(page.getByLabel(/^Email/)).toBeFocused();
    await expect(page.getByLabel(/^Email/)).toHaveAccessibleDescription(
      /Перевірте email, напр\. olena@gmail\.com/,
    );
    await expect(page.getByLabel(/Рік випуску/)).toHaveAccessibleDescription(
      /Рік — числом від 1980/,
    );
    await page.getByLabel(/^Email/).fill('olena@gmail.com');
    await page.getByLabel(/Рік випуску/).fill('2029');
    await primary(page).click();
    await expect(page.getByLabel(/Рік випуску/)).toBeFocused();
    await expect(page.getByLabel(/Рік випуску/)).toHaveAccessibleDescription(
      /Рік — не пізніше наступного/,
    );
    await page.getByLabel(/Рік випуску/).fill('2028');
    // «Інша» марка — власне поле, порожнє → помилка під ним.
    await page.getByRole('combobox', { name: 'Марка' }).click();
    await page.getByRole('option', { name: 'Інша', exact: true }).click();
    // Після «Інша» фокус — у полі «Яка марка» (e2e-r1, зауваження 2).
    await expect(page.getByLabel('Яка марка')).toBeFocused();
    await primary(page).click();
    await expect(page.getByLabel('Яка марка')).toBeFocused();
    await expect(page.getByLabel('Яка марка')).toHaveAccessibleDescription(/Вкажіть марку авто/);
    await page.getByLabel('Яка марка').fill('Geely');
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await expect(page.getByTestId('booking-review')).toContainText('Geely Corolla, 2028');
  });

  test('згода: без неї «Далі» не пускає; посилання «Політика конфіденційності» відкриває /privacy у новій вкладці', async ({
    page,
    context,
  }) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await chooseSlot(page, '2027-01-14', '10:00');
    await primary(page).click();
    await fillDetails(page, OLENA);
    await page.getByRole('checkbox', { name: /Погоджуюся на обробку/ }).uncheck();
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await expect(page.getByText('Потрібна ваша згода на обробку даних')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /Погоджуюся на обробку/ })).toBeFocused();
    const [tab] = await Promise.all([
      context.waitForEvent('page'),
      page.getByRole('link', { name: 'Політика конфіденційності' }).click(),
    ]);
    await tab.waitForLoadState();
    expect(new URL(tab.url()).pathname).toBe('/privacy');
    await tab.close();
    // Дані форми після переходу не загубились.
    await expect(page.getByLabel('Ім’я')).toHaveValue(OLENA.name);
  });
});

test.describe('M3 e2e: гонка, ліміт, дубль, немає часу', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  /** Другий клієнт — окремий контекст браузера (своя sessionStorage і cookie), той самий пристрій. */
  async function secondClient(context: BrowserContext, testInfo: TestInfo) {
    const browser = context.browser();
    if (!browser) throw new Error('немає браузера');
    const ctx = await browser.newContext({
      ...testInfo.project.use,
      baseURL: testInfo.project.use.baseURL,
      extraHTTPHeaders: { [TEST_NOW_HEADER]: TEST_NOW },
    });
    const p = await ctx.newPage();
    await p.clock.setFixedTime(new Date(TEST_NOW));
    return { ctx, page: p };
  }

  test('AC-M3-05 AC-M3-06 два клієнти в різних браузерах натискають «Підтвердити» на останнє місце одночасно', async ({
    page,
    context,
    request,
  }, testInfo) => {
    await fillSlots(request, 'obolon', [THU_10], 1); // місткість 2 → лишилось одне місце
    const b = await secondClient(context, testInfo);
    try {
      await walkToReview(page, { date: '2027-01-14', time: '10:00' });
      await walkToReview(b.page, { date: '2027-01-14', time: '10:00' });
      // Другий клієнт — інший телефон (той самий дав би «Ви вже записані»).
      await b.page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
      const phoneB = b.page.getByLabel('Телефон');
      await phoneB.fill('050 111 22 33');
      await phoneB.blur();
      await b.page.getByLabel('Ім’я').fill('Петро');
      await primary(b.page).click();
      await expectStep(b.page, 'review', 'Перевірка');

      await Promise.all([
        primary(page, 'Підтвердити запис').click(),
        primary(b.page, 'Підтвердити запис').click(),
      ]);
      const outcome = async (p: Page) => {
        await expect(p).toHaveURL(/\/booking\/success|step=time$/, { timeout: 15_000 });
        return p.url().includes('/booking/success') ? 'успіх' : 'конфлікт';
      };
      const results = [await outcome(page), await outcome(b.page)].sort();
      expect(results).toEqual(['конфлікт', 'успіх']);
      const loser = (await outcome(page)) === 'конфлікт' ? page : b.page;
      const notice = loser.getByRole('alert').filter({ has: loser.getByTestId('slot-notice') });
      await expect(loser.getByTestId('slot-notice')).toHaveText(
        'Цей час щойно зайняли. Оберіть інший — найближчі вільні: 10:30, 11:00.',
      );
      await expect(notice.getByRole('button')).toHaveText(['Обрати 10:30', 'Обрати 11:00']);
      expectHumanMessage(await visibleText(loser.getByTestId('slot-notice')));
      await expectPageOk(loser);
      await shot(loser, testInfo, 'e2e-booking-race-conflict');

      const onSlot = (await dbBookings(request)).filter((r) => r.startsAt === THU_10);
      expect(onSlot).toHaveLength(2);

      // Той, хто програв, обирає «Обрати 11:00» і записується.
      await notice.getByRole('button', { name: 'Обрати 11:00' }).click();
      await expect(loser.getByTestId('time-summary')).toHaveText(
        'AutoHex Оболонь, чт, 14 січня, 11:00',
      );
      await primary(loser).click();
      await primary(loser).click();
      await primary(loser, 'Підтвердити запис').click();
      await expect(loser.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
      expect(await dbBookings(request)).toHaveLength(3);
    } finally {
      await b.ctx.close();
    }
  });

  test('AC-M3-14 ліміт без моків: 4-й запис з того самого телефону за годину — «Забагато спроб. Спробуйте пізніше.»', async ({
    page,
    request,
  }, testInfo) => {
    for (const t of ['15:00', '15:30', '16:00']) {
      const res = await bookViaApi(request, {
        startsAt: `2027-01-15T${t}:00+02:00`,
        phone: '+380671234567',
      });
      expect(res.status()).toBe(201);
    }
    await walkToReview(page);
    await primary(page, 'Підтвердити запис').click();
    const alert = page.getByTestId('wizard-bar').getByRole('alert');
    await expect(alert).toHaveText('Забагато спроб. Спробуйте пізніше.');
    expectHumanMessage(await visibleText(alert));
    await expectStep(page, 'review', 'Перевірка');
    await expect(page.getByTestId('booking-review')).toContainText(OLENA.name);
    await expectPageOk(page);
    await shot(page, testInfo, 'e2e-booking-rate-limited');
    expect(await dbBookings(request)).toHaveLength(3);
  });

  test('дубль: той самий телефон на той самий час — «Ви вже записані на цей час. Номер запису AH-1.»', async ({
    page,
    request,
  }) => {
    const res = await bookViaApi(request, { startsAt: THU_10, phone: '+380671234567' });
    expect(res.status()).toBe(201);
    await walkToReview(page, { date: '2027-01-14', time: '10:00' });
    await primary(page, 'Підтвердити запис').click();
    const text = page.getByText('Ви вже записані на цей час. Номер запису AH-1.');
    await expect(text).toBeVisible();
    expectHumanMessage(await text.innerText());
    expect(await dbBookings(request)).toHaveLength(1);
  });

  test('немає вільного часу на 30 днів — у майстрі «Зателефонуйте — підберемо час» з телефоном філії', async ({
    page,
  }, testInfo) => {
    await page.route('**/api/branches/pozniaky/slots**', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as SlotsResponse;
      await route.fulfill({
        response: res,
        json: {
          days: body.days.map((d) => ({
            ...d,
            slots: d.slots.map((s) => ({ ...s, available: false })),
          })),
        },
      });
    });
    await page.goto('/booking?branch=pozniaky&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await expect(
      page.getByText('На найближчі 30 днів вільного часу немає. Зателефонуйте — підберемо час.'),
    ).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('link', { name: /044 334 12 91/ }),
    ).toHaveAttribute('href', 'tel:+380443341291');
    await expect(page.getByTestId('slot')).toHaveCount(0);
    // Обрати нічого не можна: «Далі» неактивна, «Інші дати» сховано (e2e-r1, зауваження 3).
    await expect(primary(page)).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Інші дати' })).toHaveCount(0);
    await expectPageOk(page);
    await shot(page, testInfo, 'e2e-booking-no-slots-30');
  });

  test('календар «Інші дати» після відкриття: зони ≥ 48, axe, без прокрутки; «Сховати календар» закриває', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await page.getByRole('button', { name: 'Інші дати' }).click();
    const calendar = page.getByTestId('other-dates');
    await expect(calendar).toBeVisible();
    await calendar.scrollIntoViewIfNeeded();
    await expectPageOk(page);
    // Кожна клітинка дня — ≥ 48×48.
    const small = await calendar.getByRole('button').evaluateAll((els) =>
      els
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width < 47.5 || r.height < 47.5)
        .map((r) => `${Math.round(r.width)}×${Math.round(r.height)}`),
    );
    expect(small).toEqual([]);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M3', 'e2e-booking-calendar-open', { fullPage: true });
    await page.getByRole('button', { name: 'Сховати календар' }).click();
    await expect(calendar).toHaveCount(0);
  });
});

test.describe('M3 e2e: offline і 500 на кроках', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  const offline = (route: { abort: (e: string) => Promise<void> }) =>
    route.abort('internetdisconnected');

  test('крок «Філія» offline: людський текст, повтор після появи мережі', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await page.route('**/api/branches', offline);
    await page.reload();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 15_000 });
    expectHumanMessage(await visibleText(alert));
    await expectPageOk(page);
    await shot(page, testInfo, 'e2e-booking-branches-offline');
    await page.unroute('**/api/branches');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByRole('radio')).toHaveCount(3);
  });

  test('крок «Послуги» 500 і offline: людський текст, «Далі» не пускає, повтор показує послуги', async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    await page.route('**/api/services', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/booking?branch=obolon');
    await expectStep(page, 'services', 'Послуги');
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити послуги', { timeout: 20_000 });
    expectHumanMessage(await visibleText(alert));
    await expectPageOk(page);
    await shot(page, testInfo, 'e2e-booking-services-error');
    await primary(page).click({ force: true });
    await expectStep(page, 'services', 'Послуги');

    // Повтор без мережі — «Немає з’єднання…».
    await page.unroute('**/api/services');
    await page.route('**/api/services', offline);
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(alert).toContainText(apiMessages.network, { timeout: 20_000 });
    expectHumanMessage(await visibleText(alert));
    await shot(page, testInfo, 'e2e-booking-services-offline');

    // Мережа повернулась — повтор показує послуги.
    await page.unroute('**/api/services');
    await expect(async () => {
      await alert.getByRole('button', { name: 'Спробувати ще раз' }).click({ timeout: 2_000 });
      await expect(page.getByRole('checkbox', { name: /^Заміна моторної оливи/ })).toBeVisible({
        timeout: 5_000,
      });
    }).toPass({ timeout: 30_000 });
  });

  test('перехід «Далі» без мережі: клієнт лишається в майстрі з людським текстом, а не на сторінці помилки браузера', async ({
    page,
    context,
  }, testInfo) => {
    await page.goto('/booking?branch=teremky');
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /^Заміна моторної оливи/);
    await context.setOffline(true);
    await primary(page).click();
    await page.waitForTimeout(1_500);
    // Знімок того, що бачить клієнт одразу після «Далі» без мережі (до D-324 — сторінка помилки браузера).
    await saveScreenshot(page, testInfo, 'M3', 'e2e-booking-next-offline', { fullPage: false });
    // Очікування: крок «Дата і час» нашого сайту з «Немає з’єднання…» (слоти Теремків ще не вантажились).
    await expect(page).toHaveURL(/\/booking\?step=time$/);
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText(apiMessages.network, { timeout: 15_000 });
    expectHumanMessage(await visibleText(alert));
    await shot(page, testInfo, 'e2e-booking-slots-offline');
    await context.setOffline(false);
    // Мережа повернулась — запит повторюється сам, без кнопки (refetchOnReconnect, D-090).
    await expect(page.getByTestId('slot').first()).toHaveText('11:30');
  });

  test('сторінка успіху offline при перезавантаженні даних — людський текст, повтор', async ({
    page,
  }) => {
    await walkToReview(page);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await page.route('**/api/bookings/public/**', offline);
    await page.reload();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 15_000 });
    expectHumanMessage(await visibleText(alert));
    await expectPageOk(page);
    await page.unrouteAll();
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
  });

  test('офлайн-помилка на «Перевірці» і 409 — axe, зони, без англійських слів', async ({
    page,
    context,
    request,
  }) => {
    await walkToReview(page);
    await context.setOffline(true);
    await primary(page, 'Підтвердити запис').click();
    const bar = page.getByTestId('wizard-bar');
    await expect(bar.getByRole('alert')).toHaveText(apiMessages.network);
    expectHumanMessage(await visibleText(bar.getByRole('alert')));
    // axe відкриває службову сторінку в контексті — запускаємо його вже з мережею,
    // інакше Chromium лишає контекст «офлайн» і після setOffline(false).
    await context.setOffline(false);
    await expectPageOk(page);
    await fillSlots(request, 'obolon', [THU_10], 2);
    await primary(page, 'Підтвердити запис').click();
    await expectStep(page, 'time', 'Дата і час');
    await expectPageOk(page);
    expectHumanMessage(await visibleText(page.getByTestId('slot-notice')));
  });
});

test.describe('M3 e2e коло 3: кроки на клієнті (D-324) — offline, історія, глибокі посилання', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  /** Запити документа /booking або RSC — після D-324 зміна кроку не має робити жодного. */
  function trackNavRequests(page: Page): string[] {
    const urls: string[] = [];
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.pathname.startsWith('/booking') || u.searchParams.has('_rsc')) urls.push(r.url());
    });
    return urls;
  }

  test('offline на «Перевірці»: «Змінити», «Назад» майстра, «Назад»/«Вперед» браузера і «Ваш запис» — лише кроки майстра, жодної сторінки помилки', async ({
    page,
    context,
  }, testInfo) => {
    await walkToReview(page, { date: '2027-01-14', time: '10:00' });
    const nav = trackNavRequests(page);
    await context.setOffline(true);

    // «Змінити: дата і час» → крок «Дата і час» з обраним часом.
    await page.getByRole('link', { name: 'Змінити: дата і час' }).click();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('time-summary')).toHaveText(
      'AutoHex Оболонь, чт, 14 січня, 10:00',
    );
    // «Назад» майстра двічі → «Філія».
    await page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
    await expectStep(page, 'services', 'Послуги');
    await page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio', { name: /AutoHex Оболонь/ })).toBeChecked();
    // Кнопки браузера без мережі.
    await page.goBack();
    await expectStep(page, 'services', 'Послуги');
    await page.goBack();
    await expectStep(page, 'time', 'Дата і час');
    await page.goForward();
    await expectStep(page, 'services', 'Послуги');
    // «Далі» до «Перевірки» без мережі.
    for (const step of ['time', 'details', 'review']) {
      await primary(page).click();
      await expect(page).toHaveURL(new RegExp(`/booking\\?step=${step}$`));
    }
    await expect(page.getByTestId('booking-review')).toContainText(OLENA.name);
    // Desktop: пункти «Ваш запис» (на «Перевірці» панелі немає, D-320) — теж без запиту.
    if (testInfo.project.name === 'desktop') {
      await page.getByRole('link', { name: 'Змінити: авто' }).click();
      await expectStep(page, 'details', 'Авто і контакти');
      await page
        .getByRole('complementary')
        .getByRole('link', { name: /Послуги/ })
        .click();
      await expectStep(page, 'services', 'Послуги');
    }
    expect(page.url()).not.toContain('chrome-error');
    expect(nav).toEqual([]);
    await page.evaluate(() => document.fonts.ready);
    await bookingShot(page, testInfo, 'e2e-r2-offline-steps');
    await context.setOffline(false);
    await expectPageOk(page);
  });

  test('«Далі» на мобільному прокручує новий крок до початку', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'довгий крок «Послуги» — на 360 px');
    await page.goto('/booking?branch=obolon');
    await expectStep(page, 'services', 'Послуги');
    await page.mouse.wheel(0, 3000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
    await page
      .getByRole('checkbox', { name: /^Заміна моторної оливи/ })
      .evaluate((el) => (el as HTMLElement).click());
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    // Заголовок нового кроку видно повністю і не під липкою шапкою (фокус на h1 може зсунути на кілька px).
    const h1 = page.getByRole('heading', { level: 1 });
    await expect(h1).toBeInViewport({ ratio: 1 });
    const header = await page.getByRole('banner').boundingBox();
    const h = await h1.boundingBox();
    expect(h && header && h.y >= header.y + header.height).toBeTruthy();
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(120);
  });

  test('історія браузера: з головної в майстер і назад — «Назад» з першого кроку повертає на головну, «Вперед» — у майстер з вибором', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('banner').getByRole('link', { name: 'Записатися' }).click();
    await expectStep(page, 'branch', 'Філія');
    await chooseBranch(page, 'AutoHex Позняки');
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await page.goBack();
    await expectStep(page, 'branch', 'Філія');
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId('hero-slots')).toBeVisible();
    await page.goForward();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio', { name: /AutoHex Позняки/ })).toBeChecked();
  });

  test('вхід за посиланням (D-043) замінює адресу: один «Назад» — і клієнт знову там, звідки прийшов', async ({
    page,
  }) => {
    await page.goto('/services');
    const row = page.getByRole('listitem').filter({ hasText: 'Розвал-сходження 3D' });
    await row.getByRole('link', { name: /Записатися/ }).click();
    await expectStep(page, 'branch', 'Філія');
    await page.goBack();
    await expect(page).toHaveURL(/\/services$/);
    await page.goto('/branches');
    await page
      .getByTestId('branch-teremky')
      .getByRole('link', { name: /^Записатися на/ })
      .click();
    await expectStep(page, 'services', 'Послуги');
    await page.goBack();
    await expect(page).toHaveURL(/\/branches$/);
  });

  test('глибокі посилання ?step=: без даних — перший незаповнений крок; з даними — запитаний; невідомий крок — перший незаповнений', async ({
    page,
    context,
  }) => {
    // Чиста вкладка (нова sessionStorage) з посиланням на «Авто і контакти».
    await page.goto('/booking?step=details');
    await expectStep(page, 'branch', 'Філія');
    await page.goto('/booking?step=nema');
    await expectStep(page, 'branch', 'Філія');

    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    // Час ще не обрано — «Перевірка» недоступна, «Послуги» доступні.
    await page.goto('/booking?step=review');
    await expectStep(page, 'time', 'Дата і час');
    await page.goto('/booking?step=services');
    await expectStep(page, 'services', 'Послуги');
    await expect(page.getByRole('checkbox', { name: /^Заміна моторної оливи/ })).toBeChecked();

    // Та сама адреса в новій вкладці — своя порожня чернетка, перший крок.
    const tab = await context.newPage();
    await tab.goto('/booking?step=services');
    await expectStep(tab, 'branch', 'Філія');
    await tab.close();
  });

  test('«Змінити» на «Перевірці» — справжнє посилання на крок (нова вкладка, видно адресу)', async ({
    page,
  }) => {
    await walkToReview(page);
    for (const [name, step] of [
      ['Змінити: філія', 'branch'],
      ['Змінити: дата і час', 'time'],
      ['Змінити: послуги', 'services'],
      ['Змінити: авто', 'details'],
    ] as const) {
      await expect(page.getByRole('link', { name })).toHaveAttribute(
        'href',
        `/booking?step=${step}`,
      );
    }
  });

  test('«Назад» браузера зі сторінки успіху не створює другу заявку і не показує зламаний майстер', async ({
    page,
    request,
  }) => {
    await walkToReview(page);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await page.goBack();
    await expect(page).toHaveURL(/\/booking\?step=\w+$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await visibleText(page.locator('main'))).not.toMatch(TECH_WORDS);
    // Чернетку очищено після успіху: майстер з початку, а не «Перевірка» з тими самими даними.
    await expectStep(page, 'branch', 'Філія');
    expect(await dbBookings(request)).toHaveLength(1);
  });
});
