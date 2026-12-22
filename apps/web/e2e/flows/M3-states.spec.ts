import { TEST_CLIENT_FETCH_HEADER, TEST_NOW_HEADER } from '@autohex/contracts';
import type { Page, Route } from '@playwright/test';
import { expect, TEST_NOW, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  bookingShot,
  checkService,
  draftOf,
  expectStep,
  fillDetails,
  fillSlots,
  OLENA,
  plain,
  primary,
  walkToReview,
} from '../helpers/booking';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

const THU_10 = '2027-01-14T10:00:00+02:00';

/** Запит чекає, поки тест не відпустить (стан «завантаження»); `fail` — відповісти 500. */
async function holdRoute(page: Page, pattern: string) {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  const state = { fail: false };
  await page.route(pattern, async (route: Route) => {
    await gate;
    if (state.fail)
      await route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
    else await route.continue();
  });
  return { release, state };
}

async function expectHumanError(page: Page) {
  // Без кодів: TECH_WORDS + окремо «500» (TECH_LEAK зачепив би ціни «від 450 ₴» у «Ваш запис»).
  const text = await visibleText(page.locator('main'));
  expect(text).not.toMatch(TECH_WORDS);
  expect(text).not.toMatch(/\b500\b/);
  await expectNoHorizontalScroll(page);
  expect(await findSmallTapTargets(page)).toEqual([]);
}

test.describe('M3 вхід у майстер за посиланням', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('AC-M3-09 ?service=brake-pads-front&branch=obolon → «Дата і час»; «Назад» → «Послуги» з відміченою послугою', async ({
    page,
  }) => {
    await page.goto('/booking?service=brake-pads-front&branch=obolon');
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByText('Крок 3 з 5')).toBeVisible();
    await page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
    await expectStep(page, 'services', 'Послуги');
    await expect(
      page.getByRole('checkbox', { name: /^Заміна передніх гальмівних колодок/ }),
    ).toBeChecked();
    await page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio', { name: /AutoHex Оболонь/ })).toBeChecked();
  });

  test('невідомі філія і послуга з посилання тихо відкидаються — майстер з першого кроку', async ({
    page,
  }) => {
    await page.goto('/booking?branch=nema&service=nema&service=oil-change');
    await expectStep(page, 'branch', 'Філія');
    await expect
      .poll(async () => {
        const d = await draftOf(page);
        return [d?.branchSlug, d?.serviceSlugs];
      })
      .toEqual([null, ['oil-change']]);
  });

  test('зайнятий час з посилання → «Дата і час» з «Цей час уже зайняли. Оберіть інший.»', async ({
    page,
    request,
  }, testInfo) => {
    await fillSlots(request, 'obolon', [THU_10], 2);
    await page.goto(`/booking?branch=obolon&service=oil-change&slot=${encodeURIComponent(THU_10)}`);
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('slot-notice')).toHaveText('Цей час уже зайняли. Оберіть інший.');
    await expect(page.locator('[data-testid="slot"][data-suggested]')).toHaveText([
      '10:30',
      '11:00',
    ]);
    await bookingShot(page, testInfo, 'booking-link-slot-taken');
  });

  test('крок, до якого ще рано (?step=review без даних), → перший незаповнений', async ({
    page,
  }) => {
    await page.goto('/booking?step=review');
    await expectStep(page, 'branch', 'Філія');
  });

  test('перезавантаження посеред майстра зберігає вибір (sessionStorage), «Ваш запис» на десктопі', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking?branch=pozniaky');
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /^Заміна моторної оливи/);
    await page.reload();
    await expectStep(page, 'services', 'Послуги');
    await expect(page.getByRole('checkbox', { name: /^Заміна моторної оливи/ })).toBeChecked();
    if (testInfo.project.name === 'desktop') {
      const summary = page.getByRole('complementary');
      await expect(summary).toContainText('Ваш запис');
      await expect(summary).toContainText('AutoHex Позняки');
      await expect(summary).toContainText('Заміна моторної оливи');
    }
  });
});

test.describe('M3 стани майстра: завантаження, помилка, повтор', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('завантаження майстра: скелетон за структурою кроку, потім «Філія»', async ({
    page,
  }, testInfo) => {
    const hold = await holdRoute(page, '**/api/branches');
    await page.goto('/booking');
    await expect(page.getByTestId('wizard-skeleton')).toBeVisible();
    await expect(primary(page)).toHaveCount(0);
    await bookingShot(page, testInfo, 'booking-loading');
    hold.release();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio')).toHaveCount(3);
  });

  test('крок «Філія»: помилка завантаження з повтором, людський текст', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    // Свіжий запит філій (після reload кешу немає) — відповідає 500.
    await page.route('**/api/branches', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.reload();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити філії. Спробуйте ще раз.', {
      timeout: 15_000,
    });
    await expectHumanError(page);
    await bookingShot(page, testInfo, 'booking-branches-error');
    await page.unroute('**/api/branches');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByRole('radio')).toHaveCount(3);
  });

  test('крок «Дата і час»: скелетон сітки, помилка слотів з повтором', async ({
    page,
  }, testInfo) => {
    const hold = await holdRoute(page, '**/api/branches/obolon/slots**');
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('slots-skeleton')).toBeVisible();
    await bookingShot(page, testInfo, 'booking-slots-loading');

    hold.state.fail = true;
    hold.release();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити вільний час. Спробуйте ще раз.', {
      timeout: 15_000,
    });
    await expectHumanError(page);
    await bookingShot(page, testInfo, 'booking-slots-error');

    hold.state.fail = false;
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByTestId('slot').first()).toHaveText('11:30');
  });

  test('«Далі» без обраного часу — підказка, крок не змінюється', async ({ page }) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await primary(page).click();
    await expect(page.getByTestId('wizard-bar').getByRole('alert')).toBeVisible();
    await expectStep(page, 'time', 'Дата і час');
  });

  test('AC-M3-14 у майстрі: 429 — «Забагато спроб. Спробуйте пізніше.» над кнопкою', async ({
    page,
  }) => {
    await walkToReview(page);
    await page.route('**/api/bookings', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'RATE_LIMITED',
          message: 'Забагато спроб. Спробуйте пізніше.',
        }),
      }),
    );
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByTestId('wizard-bar').getByRole('alert')).toHaveText(
      'Забагато спроб. Спробуйте пізніше.',
    );
    await expectStep(page, 'review', 'Перевірка');
  });
});

test.describe('M3 стани сторінки успіху', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('успіх: скелетон, потім дані; невідомий токен — «Запис не знайдено»', async ({
    page,
  }, testInfo) => {
    await walkToReview(page);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    const url = page.url();

    const hold = await holdRoute(page, '**/api/bookings/public/**');
    await page.goto(url);
    await expect(page.getByTestId('success-skeleton')).toBeVisible();
    await bookingShot(page, testInfo, 'booking-success-loading');
    hold.release();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
    await page.unrouteAll();

    await page.goto('/booking/success?token=nema-takoho-tokena-1234');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Запис не знайдено');
    await expect(
      page.getByText('Такого запису немає. Перевірте посилання або запишіться ще раз.'),
    ).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Записатися' })).toHaveAttribute(
      'href',
      '/booking',
    );
    await expectHumanError(page);
    await bookingShot(page, testInfo, 'booking-success-not-found');
  });

  test('успіх: помилка завантаження — людський текст і повтор', async ({ page }, testInfo) => {
    await walkToReview(page);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await page.route('**/api/bookings/public/**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.reload();
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('Спробуйте ще раз', { timeout: 15_000 });
    await expectHumanError(page);
    await bookingShot(page, testInfo, 'booking-success-error');
    await page.unrouteAll();
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByTestId('booking-number')).toHaveText('AH-1');
  });
});

test.describe('M3 час на головній і в /branches (D-043)', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('табло героя: скелетон, потім помилка рядка з «Оновити», потім час', async ({
    page,
  }, testInfo) => {
    await page.clock.setFixedTime(new Date(TEST_NOW));
    await page.setExtraHTTPHeaders({
      [TEST_NOW_HEADER]: TEST_NOW,
      [TEST_CLIENT_FETCH_HEADER]: '1',
    });
    const hold = await holdRoute(page, '**/api/branches/obolon/slots**');
    await page.goto('/');
    const slots = page.getByTestId('hero-slots');
    await expect(slots.getByRole('link', { name: /^Позняки/ })).toBeVisible();
    // Рядок, що вантажиться, схований від скрінрідера (aria-hidden), тож шукаємо його як елемент.
    await expect(slots.locator('li').filter({ hasText: 'Оболонь' })).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    await saveScreenshot(page, testInfo, 'M3', 'home-hero-slots-loading', { fullPage: false });
    const cta = page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' });
    const ctaBefore = await cta.boundingBox();

    hold.state.fail = true;
    hold.release();
    const row = slots.getByRole('listitem').filter({ hasText: 'Оболонь' });
    await expect(row.getByRole('alert')).toHaveText('Час не завантажився.', { timeout: 15_000 });
    // Помилка рядка — тиха, решта табло і секція «Філії» з часом працюють.
    await expect(slots.getByRole('link', { name: /^Позняки/ })).toBeVisible();
    await expect(
      page
        .getByTestId('home-branches')
        .getByTestId('branch-obolon')
        .getByRole('link', { name: 'Записатися сюди' }),
    ).toBeVisible();
    await expectHumanError(page);
    // Колонка героя не ширшає від рядка помилки: кнопка першого екрана на тому самому місці.
    expect(await cta.boundingBox()).toEqual(ctaBefore);
    await saveScreenshot(page, testInfo, 'M3', 'home-hero-slots-error', { fullPage: false });

    hold.state.fail = false;
    await row.getByRole('button', { name: 'Оновити' }).click();
    await expect(slots.getByRole('link', { name: /^Оболонь/ })).toContainText('сьогодні, 11:30');
  });

  test('D-043 ср 19:30: «Зачинено, відкриється завтра о 08:00» поруч із «Записатися на завтра, 08:00»', async ({
    page,
    freezeTime,
  }, testInfo) => {
    await freezeTime('2027-01-13T19:30:00+02:00');
    await page.goto('/branches');
    const obolon = page.getByTestId('branch-obolon');
    await expect(obolon).toContainText('Зачинено, відкриється завтра о 08:00');
    // Найраніший слот — через 2 год (21:30) — уже завтра: кнопка називає день, як і статус.
    await expect(obolon.getByRole('link', { name: 'Записатися на завтра, 08:00' })).toHaveAttribute(
      'href',
      `/booking?branch=obolon&slot=${encodeURIComponent('2027-01-14T08:00:00+02:00')}`,
    );
    await expect(
      page
        .getByTestId('branch-pozniaky')
        .getByRole('link', { name: 'Записатися на завтра, 09:00' }),
    ).toBeVisible();
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'M3', 'branches-evening');
  });
});

test.describe('M3 дані філій і послуг з API (D-043)', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('D-043 «Запис за хвилину» бере філії і ціни з API, а не з site.ts', async ({ page }) => {
    await page.clock.setFixedTime(new Date(TEST_NOW));
    await page.setExtraHTTPHeaders({
      [TEST_NOW_HEADER]: TEST_NOW,
      [TEST_CLIENT_FETCH_HEADER]: '1',
    });
    // API каже: Теремки вимкнено, колодки подорожчали до 800 ₴.
    await page.route('**/api/branches', async (route) => {
      const res = await route.fetch();
      const list = (await res.json()) as { slug: string }[];
      await route.fulfill({ response: res, json: list.filter((b) => b.slug !== 'teremky') });
    });
    await page.route('**/api/services', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as {
        categories: { services: { slug: string; priceUah: number }[] }[];
      };
      for (const c of body.categories)
        for (const s of c.services) if (s.slug === 'brake-pads-front') s.priceUah = 800;
      await route.fulfill({ response: res, json: body });
    });
    await page.goto('/#book');
    const form = page.getByRole('form', { name: 'Запис за хвилину' });
    await expect(form.getByRole('radio')).toHaveCount(2);
    await expect(form.getByText('Теремки', { exact: true })).toHaveCount(0);
    await form.getByText('Гальмівні колодки').click();
    await form.getByText('Заміна оливи').click();
    await expect
      .poll(async () => plain(await form.innerText()))
      .toContain('Робота від 1 250 ₴, близько 1 год 15 хв');
  });

  test('D-043 /privacy називає філії з їхніми адресами з API', async ({ page }) => {
    await page.goto('/privacy');
    const who = page.getByRole('main');
    await expect(who).toContainText(
      'філії Оболонь (просп. Степана Бандери, 15), Позняки (вул. Здолбунівська, 7), Теремки (просп. Академіка Глушкова, 40)',
    );
  });
});

test.describe('M3 коло 2: «Перевірка» без даних, шапка, ліміт послуг', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('«Перевірка» після перезавантаження: скелетон, потім 500 → помилка з повтором; кнопка неактивна, без «безкоштовно»', async ({
    page,
  }, testInfo) => {
    await walkToReview(page);
    const hold = await holdRoute(page, '**/api/services');
    await page.reload();
    await expectStep(page, 'review', 'Перевірка');
    // Поки послуги вантажаться — скелетон зведення, «Підтвердити запис» неактивна, сум немає.
    await expect(page.getByTestId('review-skeleton')).toBeVisible();
    await expect(primary(page, 'Підтвердити запис')).toBeDisabled();
    await expect(page.getByTestId('booking-review')).toHaveCount(0);
    expect(await visibleText(page.locator('main'))).not.toMatch(/безкоштовно|(^|\s)0 хв/);
    await bookingShot(page, testInfo, 'booking-review-loading');

    hold.state.fail = true;
    hold.release();
    const alert = page.getByRole('main').getByRole('alert').first();
    await expect(alert).toContainText('Спробуйте ще раз', { timeout: 15_000 });
    await expect(primary(page, 'Підтвердити запис')).toBeDisabled();
    expect(await visibleText(page.locator('main'))).not.toMatch(/безкоштовно|(^|\s)0 хв/);
    await expectHumanError(page);
    await bookingShot(page, testInfo, 'booking-review-error');
    // Натискання неактивної кнопки не відправляє запит.
    let posted = false;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().includes('/api/bookings')) posted = true;
    });
    await primary(page, 'Підтвердити запис').click({ force: true });
    expect(posted).toBe(false);

    hold.state.fail = false;
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByTestId('booking-review')).toContainText(
      'Заміна передніх гальмівних колодок',
    );
    expect(plain(await page.getByTestId('booking-review').innerText())).toMatch(/Разом\s+700 ₴/);
    await expect(primary(page, 'Підтвердити запис')).toBeEnabled();
  });

  test('D-315 у майстрі й на сторінці успіху в шапці немає жовтої «Записатися»; у підвалі успіху — контурна', async ({
    page,
  }) => {
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Записатися' })).toHaveCount(0);
    await page.goto('/booking/success?token=nema-takoho-tokena-1234');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Запис не знайдено');
    await expect(page.getByRole('banner').getByRole('link', { name: 'Записатися' })).toHaveCount(0);
    // Один жовтий акцент на екрані — кнопка в контенті.
    const yellow = await page.locator('.bg-accent:visible').count();
    expect(yellow).toBe(1);
  });

  test('крок «Послуги»: 11-та послуга не додається, текст ліміту одразу', async ({ page }) => {
    await page.goto('/booking?branch=obolon');
    await expectStep(page, 'services', 'Послуги');
    const boxes = page.locator('fieldset').getByRole('checkbox');
    await expect(boxes.first()).toBeVisible();
    // Клавіатурою (пробіл на чекбоксі): рядки нижче липкої панелі мишею не дістати без прокрутки.
    const toggle = async (i: number) => {
      await boxes.nth(i).focus();
      await page.keyboard.press('Space');
    };
    for (let i = 0; i < 10; i++) await toggle(i);
    await toggle(10);
    await expect(boxes.nth(10)).not.toBeChecked();
    await expect(page.getByTestId('wizard-bar').getByRole('alert')).toHaveText(
      'Не більше 10 послуг в одному записі.',
    );
    expect(((await draftOf(page))?.serviceSlugs ?? []).length).toBe(10);
  });

  test('помилка слотів: «Далі» неактивна, у помилці — телефон саме обраної філії', async ({
    page,
  }) => {
    // Позняки: номер філії (044 334 12 91) відрізняється від загального (044 334 12 90, Оболонь).
    await page.route('**/api/branches/pozniaky/slots**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/booking?branch=pozniaky&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('Не вдалося завантажити вільний час', { timeout: 15_000 });
    await expect(
      alert.getByRole('link', { name: 'або зателефонуйте 044 334 12 91' }),
    ).toHaveAttribute('href', 'tel:+380443341291');
    await expect(alert.getByText('044 334 12 90')).toHaveCount(0);
    await expect(primary(page)).toBeDisabled();
  });

  test('«Ваш запис» каже, якщо обраної послуги вже немає в каталозі', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '«Ваш запис» видно лише на ≥ 1024');
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await page.route('**/api/services', async (route) => {
      const res = await route.fetch();
      const body = (await res.json()) as {
        categories: { services: { slug: string }[] }[];
      };
      for (const c of body.categories)
        c.services = c.services.filter((x) => x.slug !== 'oil-change');
      await route.fulfill({ response: res, json: body });
    });
    await page.reload();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByRole('complementary')).toContainText(
      'Частини обраних послуг уже немає. Змініть вибір.',
    );
  });
});

test.describe('M3 коло 3: кроки без запиту до сервера, довгий email', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('D-324 «Далі» і «Назад» без мережі лишають у майстрі; кнопки браузера «Назад»/«Вперед» і перезавантаження працюють', async ({
    page,
    context,
  }) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    // Зміна кроку не робить жодного запиту до Next (ні документа, ні RSC).
    const navRequests: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/booking') && !r.url().includes('/api/')) navRequests.push(r.url());
    });
    await context.setOffline(true);
    await page.getByTestId('wizard-bar').getByRole('button', { name: 'Назад' }).click();
    await expectStep(page, 'services', 'Послуги');
    await expect(page.getByRole('checkbox', { name: /^Заміна моторної оливи/ })).toBeChecked();
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await page.getByTestId('slot').first().click();
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    expect(navRequests).toEqual([]);
    await context.setOffline(false);

    // Кнопки браузера ходять по кроках, як по сторінках.
    await page.goBack();
    await expectStep(page, 'time', 'Дата і час');
    await page.goBack();
    await expectStep(page, 'services', 'Послуги');
    await page.goForward();
    await expectStep(page, 'time', 'Дата і час');
    await page.reload();
    await expectStep(page, 'time', 'Дата і час');
    await expect(page.getByTestId('time-summary')).toContainText('AutoHex Оболонь');
  });

  test('«Перевірка» на 360 px: email на 48 символів переноситься, без горизонтальної прокрутки', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await page.getByTestId('slot').first().click();
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await fillDetails(page, OLENA);
    const email = 'olena.kovalenko.long.address.for.tests@autohex.ua';
    expect(email.length).toBeGreaterThanOrEqual(48);
    await page.getByLabel(/Email/).fill(email);
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await expect(page.getByTestId('booking-review')).toContainText(email);
    await expectNoHorizontalScroll(page);
    await bookingShot(page, testInfo, 'booking-review-long-email');
  });
});
