import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  chooseBranch,
  chooseSlot,
  checkService,
  expectPrimaryAtFormEnd,
  expectFieldBelowHeader,
  expectPrimaryOnScreen,
  expectStep,
  fillDetails,
  OLENA,
  primary,
} from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

/**
 * Правка власника «форма скролиться у вікні над кнопкою» (D-740…D-743).
 * Поріг висоти липкої панелі на телефоні — 96 px (D-741): рядок «Обрано…» 20 + кнопка 48 + відступи 3×8
 * + рамка 1 = 93; 96 — це 13 % вікна 360×740 (було ≈ 145 px, 20 %).
 */
const STICKY_MAX = 96;

/** Знімок вікна (не всієї сторінки) у docs/screenshots/FIT/after-… — як його бачить клієнт. */
const shot = (page: Page, testInfo: TestInfo, name: string) =>
  saveScreenshot(page, testInfo, 'FIT', `after-${name}`, { fullPage: false });

async function barHeight(page: Page): Promise<number> {
  return (await page.getByTestId('wizard-bar').boundingBox())?.height ?? Infinity;
}

async function expectCompactStickyBar(page: Page, mobile: boolean) {
  const bar = page.getByTestId('wizard-bar');
  await expect(bar).toHaveAttribute('data-sticky', 'true');
  expect(await bar.evaluate((el) => getComputedStyle(el).position)).toBe('sticky');
  await expectPrimaryOnScreen(page);
  if (mobile) expect(await barHeight(page)).toBeLessThanOrEqual(STICKY_MAX);
}

async function expectLayoutOk(page: Page) {
  await expectNoHorizontalScroll(page);
  expect(await findSmallTapTargets(page)).toEqual([]);
}

test.describe('FIT Майстер вміщається на екран', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('FIT AC-M3-02 AC-M3-10 AC-M3-17 компактна липка панель на кроках вибору, кнопка в кінці форми на «Авто і контакти» і «Перевірці»', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';

    // Філія: липка панель, компактна.
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await expectCompactStickyBar(page, mobile);
    await chooseBranch(page, 'AutoHex Оболонь');
    await expectCompactStickyBar(page, mobile);
    // Фото обраної філії (module/photos) і остання філія не ховаються під панеллю.
    const barTop = async () => (await page.getByTestId('wizard-bar').boundingBox())?.y ?? 0;
    const photo = page.getByTestId(
      mobile ? 'branch-option-photo-chosen-obolon' : 'branch-option-photo-obolon',
    );
    await photo.evaluate((el) => el.scrollIntoView({ block: 'nearest' }));
    expect(
      ((await photo.boundingBox())?.y ?? Infinity) + ((await photo.boundingBox())?.height ?? 0),
    ).toBeLessThanOrEqual(await barTop());
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const lastBranch = await page
      .locator('[data-testid^="branch-option-"]:not([data-testid*="photo"])')
      .last()
      .boundingBox();
    expect(lastBranch && lastBranch.y + lastBranch.height <= (await barTop())).toBeTruthy();
    await page.evaluate(() => window.scrollTo(0, 0));
    await expectLayoutOk(page);
    await shot(page, testInfo, 'branch');
    await primary(page).click();

    // Послуги: порожній вибір і «Обрано 2…» (AC-M3-10) — панель не вища за поріг.
    await expectStep(page, 'services', 'Послуги');
    await expectCompactStickyBar(page, mobile);
    await checkService(page, /Заміна передніх гальмівних колодок/);
    await checkService(page, /Заміна моторної оливи/);
    await expect(page.getByTestId('services-summary')).toContainText('Обрано 2');
    if (mobile) {
      // Ціна під назвою (D-746): назва кожної послуги, і картки «Не знаю…», — не довше 2 рядків.
      // Поріг 52 px = 2 рядки × 24 px (line-height body 16/1.5) + 4 px запасу на округлення; 3 рядки — 72 px.
      const titles = await page
        .getByTestId('service-title')
        .evaluateAll((els) => els.map((el) => [el.textContent, el.getBoundingClientRect().height]));
      expect(titles.length).toBeGreaterThan(5);
      for (const [name, height] of titles) expect(height, String(name)).toBeLessThanOrEqual(52);
    }
    await expectCompactStickyBar(page, mobile);
    // Вміст не ховається під панеллю: в кінці прокрутки останній рядок прайсу — над нею.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const rowBox = await page.locator('[data-testid^="service-option-"]').last().boundingBox();
    const barBox = await page.getByTestId('wizard-bar').boundingBox();
    expect(rowBox && barBox && rowBox.y + rowBox.height <= barBox.y).toBeTruthy();
    await expectLayoutOk(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, testInfo, 'services');
    testInfo.annotations.push({
      type: 'висота липкої панелі, px',
      description: String(Math.round(await barHeight(page))),
    });
    await primary(page).click();

    // Дата і час.
    await expectStep(page, 'time', 'Дата і час');
    await expectCompactStickyBar(page, mobile);
    await chooseSlot(page, '2027-01-14', '10:00');
    await expectCompactStickyBar(page, mobile);
    await expectLayoutOk(page);
    await shot(page, testInfo, 'time');
    await primary(page).click();

    // Авто і контакти: кнопка не липка, у кінці форми, досяжна прокруткою.
    await expectStep(page, 'details', 'Авто і контакти');
    await shot(page, testInfo, 'details-top');
    await expectPrimaryAtFormEnd(page);
    // AC-M3-02: «Далі» внизу з порожньою формою → фокус і прокрутка до «Ім’я».
    await primary(page).click();
    await expectFieldBelowHeader(page, 'customer-name');
    // Шрифт у полях — 16 px (менший iOS збільшує при фокусі).
    for (const id of ['customer-name', 'customer-phone', 'car-model', 'car-year', 'car-plate']) {
      const size = await page
        .locator(`#${id}`)
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size, id).toBeGreaterThanOrEqual(16);
    }
    if (mobile) {
      // Марка+модель і рік+номер — в один рядок і на 360 px.
      const make = await page.locator('#car-make').boundingBox();
      const model = await page.locator('#car-model').boundingBox();
      const year = await page.locator('#car-year').boundingBox();
      const plate = await page.locator('#car-plate').boundingBox();
      expect(make && model && Math.abs(make.y - model.y) < 1).toBeTruthy();
      expect(year && plate && Math.abs(year.y - plate.y) < 1).toBeTruthy();
    }
    await fillDetails(page, OLENA);
    // Помилка лише в «Модель» посередині форми: фокус туди, підпис не під шапкою.
    await page.getByLabel('Модель').fill('');
    await expectPrimaryAtFormEnd(page);
    await primary(page).click();
    await expectFieldBelowHeader(page, 'car-model');
    await page.getByLabel('Модель').fill(OLENA.model);
    if (mobile) {
      // Обрізана «…» марка має підказку з повною назвою; коротка — без неї (D-744).
      const makeValue = page.locator('#car-make > span').first();
      await expect(makeValue).not.toHaveAttribute('title');
      await page.getByRole('combobox', { name: 'Марка' }).click();
      await page.getByRole('option', { name: 'Mercedes-Benz', exact: true }).click();
      await expect(makeValue).toHaveAttribute('title', 'Mercedes-Benz');
      await page.getByRole('combobox', { name: 'Марка' }).click();
      await page.getByRole('option', { name: OLENA.make, exact: true }).click();
      await expect(makeValue).not.toHaveAttribute('title');
    }
    await expectLayoutOk(page);
    await page.locator('#car-model').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await shot(page, testInfo, 'details-middle');
    await expectPrimaryAtFormEnd(page);
    await shot(page, testInfo, 'details-bottom');
    testInfo.annotations.push({
      type: 'висота сторінки «Авто і контакти», px',
      description: String(await page.evaluate(() => document.documentElement.scrollHeight)),
    });
    await primary(page).click();

    // Перевірка: кнопка в кінці зведення, не липка.
    await expectStep(page, 'review', 'Перевірка');
    await expectLayoutOk(page);
    await shot(page, testInfo, 'review-top');
    await expectPrimaryAtFormEnd(page, 'Підтвердити запис');
    await shot(page, testInfo, 'review-bottom');
    testInfo.annotations.push({
      type: 'висота сторінки «Перевірка», px',
      description: String(await page.evaluate(() => document.documentElement.scrollHeight)),
    });
  });
});
