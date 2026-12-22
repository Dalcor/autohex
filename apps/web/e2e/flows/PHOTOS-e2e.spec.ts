import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  checkService,
  chooseSlot,
  dbBookings,
  expectStep,
  fillDetails,
  OLENA,
  primary,
} from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

/**
 * PHOTOS, e2e-тестер (коло 1): те, чого не покриває PHOTOS.spec.ts, — axe на /branches і кроці «Філія» з фото,
 * реальний CLS (PerformanceObserver layout-shift) при повільних фото, недоступні фото (500) не ламають сторінку,
 * вибір філії мишею по тексту/фото й клавіатурою (Tab, стрілки, назад) з переходом далі, повний запис до успіху
 * з філії, обраної по фото, og:* на /, /services, /branches, /booking, /privacy.
 */

const SLUGS = ['obolon', 'pozniaky', 'teremky'] as const;
const PHOTO_URL = /\/_next\/image\?.*branches/;

async function expectAxeClean(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious).toEqual([]);
}

/** Сума layout-shift з початку завантаження сторінки (Chromium). */
async function startCls(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as { __cls: number }).__cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as (PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
      })[]) {
        if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
}
/** Клік мишею в центр елемента, як клієнт (без перевірки «хто перехоплює клік» Playwright). */
async function clickCenter(page: Page, testId: string): Promise<void> {
  const box = await page.getByTestId(testId).boundingBox();
  expect(box, testId).not.toBeNull();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

const readCls = (page: Page) => page.evaluate(() => (window as unknown as { __cls: number }).__cls);

test.describe('PHOTOS e2e: /branches', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('D-721 /branches з фото: axe без serious/critical, зони ≥ 48, без прокрутки; фото не мають порожнього alt', async ({
    page,
  }) => {
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    for (const slug of SLUGS) await expect(page.getByTestId(`branch-photo-${slug}`)).toBeVisible();
    const emptyAlt = await page.evaluate(
      () => [...document.querySelectorAll('img')].filter((i) => !i.getAttribute('alt')).length,
    );
    expect(emptyAlt).toBe(0);
    await expectAxeClean(page);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    // Телефон філії — посилання tel: зоною ≥ 48.
    const tel = page.getByTestId('branch-obolon').locator('a[href^="tel:"]').first();
    const box = await tel.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(48);
  });

  test('D-721 /branches: фото вантажаться повільно (3 с) — макет не зсувається (CLS < 0,01)', async ({
    page,
  }, testInfo) => {
    await startCls(page);
    let held = 0;
    await page.route(PHOTO_URL, async (route) => {
      held += 1;
      await new Promise((r) => setTimeout(r, 3000));
      await route.continue();
    });
    // goto чекає події load, а вона — фото; тут потрібен стан «текст є, фото ще ні».
    await page.goto('/branches', { waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('branches-list').getByRole('listitem')).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready);
    const obolon = page.getByTestId('branch-photo-obolon');
    await expect.poll(() => held).toBeGreaterThan(0);
    expect(await obolon.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(0);
    const before = await page.getByTestId('branch-teremky').boundingBox();
    await saveScreenshot(page, testInfo, 'PHOTOS', 'branches-photos-loading', { fullPage: false });
    await expect
      .poll(() => obolon.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1), {
        timeout: 10_000,
      })
      .toBe(true);
    const after = await page.getByTestId('branch-teremky').boundingBox();
    expect(after?.y).toBe(before?.y);
    expect(after?.height).toBe(before?.height);
    expect(await readCls(page)).toBeLessThan(0.01);
  });

  test('D-721 /branches: фото недоступні (500) — сторінка працює, рядки не ламаються, без прокрутки', async ({
    page,
  }, testInfo) => {
    await page.route(PHOTO_URL, (route) => route.fulfill({ status: 500, body: '' }));
    await page.goto('/branches');
    await expect(page.getByTestId('branches-list').getByRole('listitem')).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'PHOTOS', 'branches-photos-broken', { fullPage: false });
    await expect(page.getByRole('link', { name: /Записатися/ }).first()).toBeVisible();
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    // Місце під фото лишається 4:3 (не розтягується на висоту рядка і не схлопується в alt-текст).
    const photo = await page.getByTestId('branch-photo-obolon').boundingBox();
    expect(photo).not.toBeNull();
    if (photo)
      expect(
        Math.abs(photo.width / photo.height - 4 / 3),
        `фото ${Math.round(photo.width)}×${Math.round(photo.height)}`,
      ).toBeLessThan(0.02);
  });
});

test.describe('PHOTOS e2e: крок «Філія»', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('D-721 крок «Філія»: axe до і після вибору, зони ≥ 48; на телефоні клік мишею по тексту картки показує фото лише в ній', async ({
    page,
  }, testInfo) => {
    const requests: string[] = [];
    page.on('request', (r) => {
      if (PHOTO_URL.test(r.url())) requests.push(r.url());
    });
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await page.evaluate(() => document.fonts.ready);
    await expectAxeClean(page);
    const mobile = testInfo.project.name === 'mobile';

    // Клік по адресі (текст картки), не по радіо.
    await page.getByTestId('branch-option-teremky').click();
    await expect(page.getByRole('radio', { name: /AutoHex Теремки/ })).toBeChecked();
    if (mobile) {
      await expect(page.getByTestId('branch-option-photo-chosen-teremky')).toBeVisible();
      await expect(page.locator('[data-testid^="branch-option-photo-chosen-"]')).toHaveCount(1);
      // Перевибір: фото переходить до нової картки.
      await page.getByTestId('branch-option-obolon').click();
      await expect(page.getByTestId('branch-option-photo-chosen-obolon')).toBeVisible();
      await expect(page.getByTestId('branch-option-photo-chosen-teremky')).toHaveCount(0);
    }
    await page.waitForLoadState('networkidle');
    expect(requests.every((u) => !mobile || /obolon|teremky/.test(u))).toBe(true);
    await expectAxeClean(page);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
  });

  test('D-721 крок «Філія» з клавіатури: Tab, ArrowDown/ArrowUp, Space; «Далі» з клавіатури веде на «Послуги», назад — вибір і фото на місці', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    const focusedRadio = () =>
      page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type === 'radio');
    for (let i = 0; i < 30 && !(await focusedRadio()); i++) await page.keyboard.press('Tab');
    expect(await focusedRadio()).toBe(true);
    await page.keyboard.press('Space');
    await expect(page.getByRole('radio', { name: /AutoHex Оболонь/ })).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /AutoHex Теремки/ })).toBeChecked();
    await page.keyboard.press('ArrowUp');
    const pozniaky = page.getByRole('radio', { name: /AutoHex Позняки/ });
    await expect(pozniaky).toBeChecked();
    await expect(pozniaky).toBeFocused();
    if (testInfo.project.name === 'mobile')
      await expect(page.getByTestId('branch-option-photo-chosen-pozniaky')).toBeVisible();

    // До «Далі» — Tab (без миші), Enter.
    const next = primary(page);
    for (let i = 0; i < 40; i++) {
      if (await next.evaluate((el) => el === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
    await expectStep(page, 'services', 'Послуги');

    await page.goBack();
    await expectStep(page, 'branch', 'Філія');
    await expect(page.getByRole('radio', { name: /AutoHex Позняки/ })).toBeChecked();
    if (testInfo.project.name === 'mobile')
      await expect(page.getByTestId('branch-option-photo-chosen-pozniaky')).toBeVisible();
    else await expect(page.getByTestId('branch-option-photo-pozniaky')).toBeVisible();
  });

  test('F-02 D-721 повний запис: філію обрано по фото (desktop) / по картці з фото (mobile) → успіх, заявка у філії', async ({
    page,
    request,
  }, testInfo) => {
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    if (testInfo.project.name === 'desktop') {
      // Клієнт клікає саме по фото Позняків (мишею в точку фото: над ним шар label ::after).
      await clickCenter(page, 'branch-option-photo-pozniaky');
    } else {
      await page.getByTestId('branch-option-pozniaky').click();
      await expect(page.getByTestId('branch-option-photo-chosen-pozniaky')).toBeVisible();
      // Клік по фото обраної картки не знімає вибір.
      await clickCenter(page, 'branch-option-photo-chosen-pozniaky');
    }
    await expect(page.getByRole('radio', { name: /AutoHex Позняки/ })).toBeChecked();
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /Заміна передніх гальмівних колодок/);
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '10:00');
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await fillDetails(page, OLENA);
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await expect(page.getByTestId('booking-review')).toContainText('AutoHex Позняки');
    await primary(page, 'Підтвердити запис').click();
    await expect(page).toHaveURL(/\/booking\/success\?token=[\w-]+$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.locator('body')).toContainText('Позняки');
    const rows = await dbBookings(request);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0])).toContain('pozniaky');
    await saveScreenshot(page, testInfo, 'PHOTOS', 'booking-success-from-photo', {
      fullPage: false,
    });
  });
});

test.describe('PHOTOS e2e: прев’ю посилань', () => {
  test('D-722 D-724 og:image (JPEG, абсолютна) і свої og:title/og:description на /, /services, /branches, /booking, /privacy', async ({
    page,
    request,
    resetDb,
    freezeTime,
  }) => {
    await resetDb();
    await freezeTime();
    const meta = (sel: string) => page.locator(sel).first().getAttribute('content');
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    let image: string | null = null;
    for (const path of ['/', '/services', '/branches', '/booking', '/privacy']) {
      await page.goto(path);
      const og = await meta('meta[property="og:image"]');
      expect(og, path).toMatch(/^https?:\/\/[^/]+\/images\/og\/default\.jpg$/);
      expect(await meta('meta[property="og:image:type"]'), path).toBe('image/jpeg');
      expect(await meta('meta[name="twitter:image"]'), path).toBe(og);
      const title = await meta('meta[property="og:title"]');
      const description = await meta('meta[property="og:description"]');
      expect(title, path).toBe(await page.title());
      expect(await meta('meta[name="twitter:title"]'), path).toBe(title);
      expect(description, path).toBeTruthy();
      expect(description, path).toBe(await meta('meta[name="description"]'));
      expect(await meta('meta[name="twitter:description"]'), path).toBe(description);
      titles.add(title ?? '');
      descriptions.add(description ?? '');
      image = og;
    }
    expect(titles.size).toBe(5);
    expect(descriptions.size).toBe(5);
    const res = await request.get(new URL(image ?? '', 'http://x').pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/jpeg');
    const body = await res.body();
    // Сигнатура JPEG (FF D8 FF), а не WebP з розширенням .jpg.
    expect([...body.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
  });
});
