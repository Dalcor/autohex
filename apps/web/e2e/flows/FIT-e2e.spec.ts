import AxeBuilder from '@axe-core/playwright';
import { apiMessages } from '@autohex/contracts';
import type { Locator, Page, TestInfo } from '@playwright/test';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { bookingRows, createBooking } from '../helpers/admin';
import {
  bookViaApi,
  chooseBranch,
  chooseSlot,
  checkService,
  daySlots,
  dbBookings,
  expectFieldBelowHeader,
  expectPrimaryAtFormEnd,
  expectPrimaryOnScreen,
  expectStep,
  fillDetails,
  fillSlots,
  OLENA,
  plain,
  primary,
  walkToReview,
} from '../helpers/booking';
import { TECH_LEAK, TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/**
 * E2E-перевірка правки FIT (e2e-tester, коло 1): майстер запису на телефоні не «вікно» над липкою кнопкою.
 * Скріншоти — docs/screenshots/FIT/e2e-*.
 */

const THU_10 = '2027-01-14T10:00:00+02:00';
const STICKY_MAX = 96;

const shot = (page: Page, testInfo: TestInfo, name: string, fullPage = false) =>
  saveScreenshot(page, testInfo, 'FIT', `e2e-${name}`, { fullPage });

async function serious(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

async function expectPageOk(page: Page) {
  await expectNoHorizontalScroll(page);
  expect(await findSmallTapTargets(page)).toEqual([]);
  expect(await serious(page)).toEqual([]);
}

/** Жодного вкладеного вертикального скрол-контейнера в main: прокручується лише сторінка. */
async function expectNoInnerVerticalScroll(page: Page) {
  const inner = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('main *'))
      .filter((el) => {
        const s = getComputedStyle(el);
        return (
          /(auto|scroll)/.test(s.overflowY) &&
          el.scrollHeight > el.clientHeight + 1 &&
          el.clientHeight > 0
        );
      })
      .map((el) => `${el.tagName} ${el.className.toString().slice(0, 60)}`),
  );
  expect(inner).toEqual([]);
}

/** Шрифт усіх видимих полів введення ≥ 16 px (iOS не збільшує сторінку при фокусі). */
async function expectInputFont16(page: Page) {
  const small = await page.evaluate(() =>
    Array.from(
      document.querySelectorAll<HTMLElement>('main input, main textarea, main [role="combobox"]'),
    )
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && !el.classList.contains('sr-only');
      })
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
      .map((el) => `${el.id || el.tagName} ${getComputedStyle(el).fontSize}`),
  );
  expect(small).toEqual([]);
}

/** Елемент у вікні й не перекритий липкою панеллю чи шапкою (у його центрі — він сам). */
async function expectNotCovered(locator: Locator) {
  await expect(locator).toBeInViewport({ ratio: 1 });
  const covered = await locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const pts: [number, number][] = [
      [r.left + r.width / 2, r.top + 2],
      [r.left + r.width / 2, r.bottom - 2],
    ];
    return pts.some(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return !hit || !(el === hit || el.contains(hit) || hit.contains(el));
    });
  });
  expect(covered, 'елемент перекрито').toBe(false);
}

async function expectCompactSticky(page: Page, mobile: boolean) {
  const bar = page.getByTestId('wizard-bar');
  await expect(bar).toHaveAttribute('data-sticky', 'true');
  await expectPrimaryOnScreen(page);
  const h = (await bar.boundingBox())?.height ?? Infinity;
  if (mobile) expect(h).toBeLessThanOrEqual(STICKY_MAX);
  return h;
}

/**
 * На кроці з липкою панеллю фокус з клавіатури не ховається під панель (WCAG 2.4.11, D-743): ні повністю, ні частково —
 * рядок з фокусом (весь <label>, з назвою й ціною) докручується над панеллю (D-751).
 */
async function tabFocusVsBar(page: Page, presses: number): Promise<string[]> {
  const bar = page.getByTestId('wizard-bar');
  const hidden: string[] = [];
  const partial: string[] = [];
  for (let i = 0; i < presses; i++) {
    await page.keyboard.press('Tab');
    // Докрутка рядка — у наступному кадрі після focusin.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    const res = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (
        !el ||
        el === document.body ||
        el.closest('[data-testid="wizard-bar"]') ||
        el.closest('header, footer')
      )
        return null;
      const target = (el.closest('label') ?? el) as HTMLElement;
      const r = target.getBoundingClientRect();
      return { bottom: r.bottom, top: r.top, name: (target.textContent ?? '').trim().slice(0, 30) };
    });
    if (!res) continue;
    const barBox = await bar.boundingBox();
    if (!barBox) continue;
    if (res.top >= barBox.y - 1)
      hidden.push(`${res.name} top ${Math.round(res.top)} ≥ ${Math.round(barBox.y)}`);
    else if (res.bottom > barBox.y + 1)
      partial.push(`${res.name}: ${Math.round(res.bottom - barBox.y)} px під панеллю`);
  }
  expect(hidden, 'фокус повністю під липкою панеллю').toEqual([]);
  expect(partial, 'рядок з фокусом частково під липкою панеллю').toEqual([]);
  return partial;
}

test.describe('FIT e2e-r1', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('FIT F-02 повний шлях: кроки, стани, axe, sticky, кнопка в кінці форми, успіх', async ({
    page,
    request,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    const heights: Record<string, number> = {};

    // Завантаження: скелетон (затримка філій).
    await page.route('**/api/branches*', async (r) => {
      await new Promise((res) => setTimeout(res, 800));
      await r.continue();
    });
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await page.unroute('**/api/branches*');
    heights.branch = await expectCompactSticky(page, mobile);
    await expectPageOk(page);
    await expectNoInnerVerticalScroll(page);
    const partialBranch = await tabFocusVsBar(page, 8);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await chooseBranch(page, 'AutoHex Оболонь');
    await expectCompactSticky(page, mobile);
    await shot(page, testInfo, 'branch');
    await primary(page).click();

    // Послуги: різні ціни — безкоштовно / від / фікс.
    await expectStep(page, 'services', 'Послуги');
    heights.servicesEmpty = await expectCompactSticky(page, mobile);
    const price = (slug: string) =>
      page.getByTestId(`service-option-${slug}`).locator('span').last();
    expect(plain(await price('diagnostics-general').innerText())).toBe('безкоштовно');
    expect(plain(await price('oil-change').innerText())).toBe('від 450 ₴');
    expect(plain(await price('brake-pads-front').innerText())).toBe('700 ₴');
    expect(plain(await price('panel-painting').innerText())).toBe('від 4 500 ₴');
    for (const slug of [
      'diagnostics-general',
      'oil-change',
      'brake-pads-front',
      'panel-painting',
    ]) {
      const row = page.getByTestId(`service-option-${slug}`);
      const title = await row.getByTestId('service-title').boundingBox();
      const p = await price(slug).boundingBox();
      const rowBox = await row.boundingBox();
      // Ціна в межах рядка; на телефоні під назвою, на десктопі праворуч.
      expect(p && rowBox && p.x + p.width <= rowBox.x + rowBox.width + 0.5).toBeTruthy();
      if (mobile) expect(p && title && p.y >= title.y + title.height - 0.5).toBeTruthy();
      else expect(p && title && p.x >= title.x + title.width).toBeTruthy();
    }
    await checkService(page, /Огляд і консультація майстра/);
    await checkService(page, /Заміна моторної оливи/);
    await checkService(page, /Заміна передніх гальмівних колодок/);
    await expect(page.getByTestId('services-summary')).toContainText('Обрано 3');
    heights.services3 = await expectCompactSticky(page, mobile);
    await expectNoInnerVerticalScroll(page);
    await expectPageOk(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    const partialServices = await tabFocusVsBar(page, 24);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, testInfo, 'services');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await shot(page, testInfo, 'services-end');
    await primary(page).click();

    // Дата і час: стрічка днів.
    await expectStep(page, 'time', 'Дата і час');
    heights.time = await expectCompactSticky(page, mobile);
    const strip = await page.getByTestId('day-2027-01-14').evaluate((el) => {
      let p: HTMLElement | null = el.parentElement;
      while (p && !/(auto|scroll)/.test(getComputedStyle(p).overflowX)) p = p.parentElement;
      const tiles = Array.from(p?.querySelectorAll('button') ?? []).map((b) =>
        b.getBoundingClientRect(),
      );
      return {
        scrollable: !!p && p.scrollWidth > p.clientWidth,
        visibleRight: p?.getBoundingClientRect().right ?? 0,
        tiles: tiles.map((r) => ({ x: r.x, w: r.width, h: r.height })),
      };
    });
    for (const t of strip.tiles) expect(t.h).toBeGreaterThanOrEqual(48);
    if (mobile) {
      expect(strip.scrollable).toBe(true);
      // 3 плитки повністю і зріз четвертої (D-749).
      const vw = page.viewportSize()!.width;
      const full = strip.tiles.filter((t) => t.x >= 0 && t.x + t.w <= vw);
      expect(full.length).toBe(3);
      const fourth = strip.tiles[3];
      expect(fourth && fourth.x < vw && fourth.x + fourth.w > vw).toBe(true);
    }
    // Остання плитка досяжна прокруткою стрічки, сторінка вбік не їде.
    const lastDay = page.locator('[data-testid^="day-"]:not([disabled])').last();
    await lastDay.scrollIntoViewIfNeeded();
    await lastDay.click();
    await expect(lastDay).toHaveAttribute('aria-pressed', 'true');
    await expectNoHorizontalScroll(page);
    await chooseSlot(page, '2027-01-14', '10:00');
    await expectCompactSticky(page, mobile);
    await expectNoInnerVerticalScroll(page);
    await expectPageOk(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, testInfo, 'time');
    // Остання кнопка-слот у кінці прокрутки — над панеллю.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expectNotCovered(page.getByTestId('slot').last());
    await primary(page).click();

    // Авто і контакти: порожня форма → помилки, фокус (AC-M3-02).
    await expectStep(page, 'details', 'Авто і контакти');
    await expectInputFont16(page);
    await expectNoInnerVerticalScroll(page);
    await expect(page.getByTestId('wizard-bar')).toHaveAttribute('data-sticky', 'false');
    // Перший екран: панелі внизу вікна немає — під шапкою лише форма.
    const barTop = (await page.getByTestId('wizard-bar').boundingBox())!.y;
    expect(barTop).toBeGreaterThan(page.viewportSize()!.height);
    await shot(page, testInfo, 'details-top');
    await expectPrimaryAtFormEnd(page);
    await primary(page).click();
    await expectFieldBelowHeader(page, 'customer-name');
    const errors = page.locator('main [id$="-error"], main [role="alert"]');
    expect(await errors.count()).toBeGreaterThanOrEqual(4);
    expect(await visibleText(page.locator('main form').first())).not.toMatch(TECH_WORDS); // лічильник «0 / 500» — законне число
    await expectPageOk(page);
    await shot(page, testInfo, 'details-errors');
    await shot(page, testInfo, 'details-errors-full', true);

    // «Інша» марка: власне поле, фокус у ньому, порожнє → помилка, потім довга назва.
    await fillDetails(page, OLENA);
    await page.getByRole('combobox', { name: 'Марка' }).click();
    await page.getByRole('option', { name: 'Інша', exact: true }).click();
    const other = page.locator('#car-make-other');
    await expect(other).toBeFocused();
    await expectNoHorizontalScroll(page);
    await expectInputFont16(page);
    await primary(page).click();
    await expectFieldBelowHeader(page, 'car-make-other');
    await expect(page.getByText('Вкажіть марку авто')).toBeVisible();
    await shot(page, testInfo, 'details-other-make-error');
    await other.fill('Великий Китайський Кросовер Motors');
    await expectPageOk(page);
    await other.scrollIntoViewIfNeeded();
    await shot(page, testInfo, 'details-other-make');

    // Довга марка в Select: «…», без горизонтальної прокрутки.
    await page.getByRole('combobox', { name: 'Марка' }).click();
    await expectNoHorizontalScroll(page);
    await page.getByRole('option', { name: 'Mercedes-Benz', exact: true }).click();
    await expect(other).toHaveCount(0);
    const makeBox = await page.locator('#car-make').boundingBox();
    const modelBox = await page.locator('#car-model').boundingBox();
    expect(makeBox && modelBox && makeBox.x + makeBox.width <= modelBox.x).toBeTruthy();
    await expectNoHorizontalScroll(page);
    await page.locator('#car-make').scrollIntoViewIfNeeded();
    await shot(page, testInfo, 'details-long-make');
    // Довга марка з «Іншої» — повертаємо і завершуємо з нею.
    await page.getByRole('combobox', { name: 'Марка' }).click();
    await page.getByRole('option', { name: 'Інша', exact: true }).click();
    await page.locator('#car-make-other').fill('Geely');
    await page.locator('#comment').fill('Стукає спереду справа на ямах, найсильніше на холодну.');
    await expectPrimaryAtFormEnd(page);
    await shot(page, testInfo, 'details-bottom');
    await primary(page).click();

    // Перевірка: кнопка в кінці зведення.
    await expectStep(page, 'review', 'Перевірка');
    const review = page.getByTestId('booking-review');
    await expect(review).toContainText('Geely Corolla');
    await expect(review).toContainText('безкоштовно');
    await expectNoInnerVerticalScroll(page);
    await expectPageOk(page);
    await shot(page, testInfo, 'review-top');
    await expectPrimaryAtFormEnd(page, 'Підтвердити запис');
    await shot(page, testInfo, 'review-bottom');

    // Відправка: стан «Надсилаємо…» (затримка), потім успіх.
    await page.route('**/api/bookings', async (r) => {
      await new Promise((res) => setTimeout(res, 800));
      await r.continue();
    });
    await primary(page, 'Підтвердити запис').click();
    await expect(primary(page, /Надсилаємо/)).toBeDisabled();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await expectPageOk(page);
    await shot(page, testInfo, 'success');
    const rows = await dbBookings(request);
    expect(rows).toHaveLength(1);
    testInfo.annotations.push({
      type: 'висоти липкої панелі',
      description: JSON.stringify(heights),
    });
    testInfo.annotations.push({
      type: 'фокус частково під панеллю',
      description: JSON.stringify({ branch: partialBranch, services: partialServices }),
    });
  });

  test('FIT AC-M3-11 AC-M3-12 офлайн на «Перевірці» → людський текст над кнопкою, обидва у вікні; повтор → одна заявка', async ({
    page,
    context,
    request,
  }, testInfo) => {
    await walkToReview(page);
    await context.setOffline(true);
    await primary(page, 'Підтвердити запис').click();
    const bar = page.getByTestId('wizard-bar');
    const alert = bar.getByRole('alert');
    await expect(alert).toHaveText(apiMessages.network);
    const text = await alert.innerText();
    expect(text).not.toMatch(TECH_LEAK);
    expect(text).not.toMatch(/\b[A-Za-z]{3,}\b/);
    await expectNotCovered(alert);
    await expectNotCovered(primary(page, 'Підтвердити запис'));
    await shot(page, testInfo, 'review-offline');
    await context.setOffline(false);
    // axe — після повернення мережі (AxeBuilder в офлайн-контексті ламає емуляцію мережі Playwright); текст помилки на місці.
    await expect(alert).toHaveText(apiMessages.network);
    await expectPageOk(page);
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    expect(await dbBookings(request)).toHaveLength(1);
  });

  test('FIT 500 на «Перевірці»: людський текст, кнопка досяжна', async ({ page }, testInfo) => {
    await walkToReview(page);
    await page.route('**/api/bookings', (r) =>
      r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: '{"statusCode":500,"message":"Internal Server Error"}',
      }),
    );
    await primary(page, 'Підтвердити запис').click();
    const alert = page.getByTestId('wizard-bar').getByRole('alert');
    await expect(alert).toBeVisible();
    const text = await alert.innerText();
    expect(text).not.toMatch(TECH_LEAK);
    expect(text).not.toMatch(/\b[A-Za-z]{3,}\b/);
    await expectNotCovered(alert);
    await expectNotCovered(primary(page, 'Підтвердити запис'));
    await shot(page, testInfo, 'review-500');
  });

  test('FIT F-04 AC-M3-06 конфлікт слоту: повідомлення і «Обрати 10:30» не під липкою панеллю', async ({
    page,
    request,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    await fillSlots(request, 'obolon', [THU_10], 1);
    await walkToReview(page);
    expect((await bookViaApi(request, { startsAt: THU_10, phone: '+380501112233' })).status()).toBe(
      201,
    );
    await primary(page, 'Підтвердити запис').click();
    await expectStep(page, 'time', 'Дата і час');
    const notice = page.getByTestId('slot-notice');
    await expect(notice).toContainText('Цей час щойно зайняли');
    await expectNotCovered(notice);
    const pick = page.getByRole('button', { name: 'Обрати 10:30' });
    await expectNotCovered(pick);
    await expectCompactSticky(page, mobile);
    expect(await visibleText(page.locator('main'))).not.toMatch(TECH_WORDS);
    await expectPageOk(page);
    await shot(page, testInfo, 'conflict');
    await pick.click();
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
  });

  test('FIT F-06 повний день: текст і «Обрати пт, 15 січня» не під липкою панеллю', async ({
    page,
    request,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    await fillSlots(request, 'obolon', daySlots('2027-01-14', '08:00', '19:00'), 2);
    await page.goto('/booking?branch=obolon&service=oil-change');
    await expectStep(page, 'time', 'Дата і час');
    await page.getByTestId('day-2027-01-14').click();
    const pick = page.getByRole('button', { name: 'Обрати пт, 15 січня' });
    await pick.scrollIntoViewIfNeeded();
    await expectNotCovered(pick);
    await expectNotCovered(page.getByText('На цей день місць немає.', { exact: false }));
    await expectCompactSticky(page, mobile);
    await expectPageOk(page);
    await shot(page, testInfo, 'day-full');
    await pick.click();
    await expect(page.getByTestId('day-2027-01-15')).toHaveAttribute('aria-pressed', 'true');
  });

  test('FIT адмінка: діалог скасування з Textarea у вікні, поле ≥ 96, шрифт ≥ 16, зони, axe', async ({
    adminPage: page,
    request,
  }, testInfo) => {
    await createBooking(request);
    await page.goto('/admin/bookings');
    await bookingRows(page).first().getByRole('link').click();
    await page.getByRole('button', { name: 'Скасувати', exact: true }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    const ta = dialog.getByLabel(/Причина/);
    const taBox = await ta.boundingBox();
    expect(taBox?.height ?? 0).toBeGreaterThanOrEqual(96);
    expect(
      await ta.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(16);
    await ta.fill('Клієнт передумав, перенесе на наступний тиждень після відрядження. '.repeat(3));
    await expect(dialog).toBeInViewport({ ratio: 1 });
    await expectNotCovered(dialog.getByRole('button', { name: 'Скасувати заявку' }));
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    expect(await serious(page)).toEqual([]);
    await shot(page, testInfo, 'admin-cancel-dialog');
    await dialog.getByRole('button', { name: 'Скасувати заявку' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(
      page.getByRole('status').filter({ hasText: 'Статус змінено: Скасована' }),
    ).toBeVisible();
  });
});
