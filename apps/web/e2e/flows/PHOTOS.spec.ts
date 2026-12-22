import { TEST_CLIENT_FETCH_HEADER, TEST_NOW_HEADER } from '@autohex/contracts';
import type { Locator, Page } from '@playwright/test';
import { expect, TEST_NOW, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { chooseBranch, expectStep } from '../helpers/booking';
import { saveScreenshot } from '../helpers/screens';

/**
 * Фото філій і прев’ю посилань (D-720…D-724): фото з alt і фіксованими розмірами на /branches і в кроці
 * «Філія», без зсуву макета; og:image і twitter:image на головній.
 */
const ALTS: Record<string, RegExp> = {
  obolon: /^AutoHex Оболонь з вулиці/,
  pozniaky: /^AutoHex Позняки з вулиці/,
  teremky: /^AutoHex Теремки всередині/,
};

/** Фото завантажене (не бите), WebP 640×480 з атрибутами розмірів і потрібним alt. */
async function expectPhoto(img: Locator, slug: string): Promise<void> {
  await expect(img).toHaveAttribute('alt', ALTS[slug] ?? /./);
  await expect(img).toHaveAttribute('width', '640');
  await expect(img).toHaveAttribute('height', '480');
  await expect(img).toHaveAttribute(
    'src',
    new RegExp(`branches%2F${slug}\\.webp|branches/${slug}\\.webp`),
  );
  await img.scrollIntoViewIfNeeded();
  await expect
    // > 1: не прозорий data-GIF 1×1 з <picture>, а справжнє фото.
    .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 1))
    .toBe(true);
  // Відображення 4:3 — без розтягування (контейнер з фіксованим співвідношенням).
  const box = await img.boundingBox();
  expect(box).not.toBeNull();
  if (box) expect(Math.abs(box.width / box.height - 4 / 3)).toBeLessThan(0.02);
}

async function allImagesLoaded(page: Page): Promise<void> {
  await page.evaluate(async () => {
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((r) => setTimeout(r, 300));
    window.scrollTo(0, 0);
  });
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.images]
          .filter((i) => i.offsetParent !== null)
          .every((i) => i.complete && i.naturalWidth > 0),
      ),
    )
    .toBe(true);
}

test.describe('PHOTOS фото філій і прев’ю посилань', () => {
  test.beforeEach(async ({ resetDb, freezeTime }) => {
    await resetDb();
    await freezeTime();
  });

  test('D-721 /branches: у кожному рядку фото філії з alt і 640×480; перше — eager, решта — lazy; без зсуву', async ({
    page,
  }, testInfo) => {
    await page.goto('/branches');
    await page.evaluate(() => document.fonts.ready);
    const list = page.getByTestId('branches-list');
    await expect(list.getByRole('listitem')).toHaveCount(3);

    for (const [i, slug] of ['obolon', 'pozniaky', 'teremky'].entries()) {
      const img = page.getByTestId(`branch-photo-${slug}`);
      await expect(img).toHaveAttribute('loading', i === 0 ? 'eager' : 'lazy');
      await expectPhoto(img, slug);
    }

    // На телефоні мініатюра 96×72 праворуч від назви (менше, ніж 112×84, — рядок майже не росте); на ≥1024 — у своїй колонці.
    const photo = await page.getByTestId('branch-photo-obolon').boundingBox();
    const title = await page
      .getByTestId('branch-obolon')
      .getByRole('heading', { level: 2 })
      .boundingBox();
    expect(photo && title).toBeTruthy();
    if (photo && title) {
      if (testInfo.project.name === 'mobile') {
        expect(Math.round(photo.width)).toBe(96);
        expect(photo.x).toBeGreaterThan(title.x);
      } else {
        expect(photo.x).toBeLessThan(title.x);
      }
    }

    // CLS: висота рядка не змінюється після завантаження фото (розміри зарезервовано).
    const rowBefore = (await page.getByTestId('branch-teremky').boundingBox())?.height;
    await allImagesLoaded(page);
    const rowAfter = (await page.getByTestId('branch-teremky').boundingBox())?.height;
    expect(rowAfter).toBe(rowBefore);

    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'PHOTOS', 'branches');
    await saveScreenshot(page, testInfo, 'PHOTOS', 'branches-first-screen', { fullPage: false });
  });

  test('D-721 /branches: скелетон резервує місце під фото того ж розміру', async ({
    page,
  }, testInfo) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    // Сервер не робить prefetch (D-200) — список вантажиться в браузері, і запит можна притримати.
    await page.setExtraHTTPHeaders({
      [TEST_NOW_HEADER]: TEST_NOW,
      [TEST_CLIENT_FETCH_HEADER]: '1',
    });
    await page.route('**/api/branches', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/branches');
    const skeletonRow = page
      .getByTestId('branches-list')
      .locator('ul[aria-hidden="true"] > li')
      .first();
    await expect(skeletonRow).toBeVisible();
    const skeletonPhoto = await skeletonRow.locator('> div').first().boundingBox();
    await saveScreenshot(page, testInfo, 'PHOTOS', 'branches-loading', { fullPage: false });
    release();
    const photo = page.getByTestId('branch-photo-obolon');
    await expect(photo).toBeVisible();
    const real = await photo.boundingBox();
    expect(skeletonPhoto && real).toBeTruthy();
    if (skeletonPhoto && real) {
      expect(Math.round(skeletonPhoto.width)).toBe(Math.round(real.width));
      expect(Math.round(skeletonPhoto.height)).toBe(Math.round(real.height));
    }
  });

  test('D-721 головна: секція «Філії» без фото (фото лише на /branches і в кроці «Філія»)', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('branch-obolon')).toBeVisible();
    await expect(page.locator('[data-testid^="branch-photo-"]')).toHaveCount(0);
  });

  test('D-721 крок «Філія»: на ≥640 мініатюри з alt і 640×480 вантажаться одразу; на телефоні до вибору — жодного запиту фото, після — рівно один', async ({
    page,
  }, testInfo) => {
    const photoRequests: string[] = [];
    page.on('request', (r) => {
      if (/\/_next\/image\?.*branches/.test(r.url())) photoRequests.push(r.url());
    });
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState('networkidle');
    const mobile = testInfo.project.name === 'mobile';

    for (const slug of ['obolon', 'pozniaky', 'teremky']) {
      const img = page.getByTestId(`branch-option-photo-${slug}`);
      await expect(img).toHaveAttribute('alt', ALTS[slug] ?? /./);
      // Мініатюри в першому екрані ≥640 — eager; на телефоні <picture> бере прозорий data-GIF замість фото.
      await expect(img).toHaveAttribute('loading', 'eager');
      if (mobile) await expect(img).toBeHidden();
      else await expectPhoto(img, slug);
    }
    expect(photoRequests).toHaveLength(mobile ? 0 : 3);
    // alt не дописується до назви радіокнопки (фото поза <label>).
    await expect(page.getByRole('radio', { name: /AutoHex Оболонь/ })).not.toHaveAccessibleName(
      /з вулиці/,
    );
    await saveScreenshot(page, testInfo, 'PHOTOS', 'booking-branch', { fullPage: false });

    await chooseBranch(page, 'AutoHex Позняки');
    const chosen = page.getByTestId('branch-option-photo-chosen-pozniaky');
    if (mobile) {
      await expectPhoto(chosen, 'pozniaky');
      expect(Math.round((await chosen.boundingBox())?.width ?? 0)).toBe(192);
      await expect(page.getByTestId('branch-option-photo-chosen-obolon')).toHaveCount(0);
    } else {
      // На ≥640 фото обраної картки не потрібне (є мініатюра): display:none + lazy — без запиту.
      await expect(chosen).toBeHidden();
    }
    await page.waitForLoadState('networkidle');
    expect(photoRequests).toHaveLength(mobile ? 1 : 3);
    if (mobile) expect(photoRequests[0]).toContain('pozniaky');
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'PHOTOS', 'booking-branch-chosen', { fullPage: false });

    // Клік по фото (не по тексту) теж обирає філію — уся картка є зоною вибору.
    if (!mobile) {
      // Над фото лежить шар label (::after), тому клікаємо мишею в точку фото, як клієнт.
      const box = await page.getByTestId('branch-option-photo-teremky').boundingBox();
      expect(box).not.toBeNull();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(page.getByRole('radio', { name: /AutoHex Теремки/ })).toBeChecked();
    }
  });

  test('D-721 крок «Філія» з клавіатури: Tab на радіокнопку — видимий контур картки, стрілка обирає наступну філію', async ({
    page,
  }, testInfo) => {
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    const focusedRadio = () =>
      page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.type === 'radio');
    for (let i = 0; i < 30 && !(await focusedRadio()); i++) await page.keyboard.press('Tab');
    expect(await focusedRadio()).toBe(true);

    const card = page.getByTestId('branch-option-obolon');
    await expect(page.getByRole('radio', { name: /AutoHex Оболонь/ })).toBeFocused();
    await expect(card).toHaveCSS('outline-style', 'solid');
    await expect(card).toHaveCSS('outline-width', '3px');
    await saveScreenshot(page, testInfo, 'PHOTOS', 'booking-branch-keyboard', { fullPage: false });

    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('radio', { name: /AutoHex Позняки/ })).toBeChecked();
    await expect(page.getByRole('radio', { name: /AutoHex Позняки/ })).toBeFocused();
    await expect(page.getByTestId('branch-option-pozniaky')).toHaveCSS('outline-style', 'solid');
    await expect(card).not.toHaveCSS('outline-style', 'solid');
  });

  test('D-722 D-724 og:image і twitter:image — абсолютна адреса default.jpg 1200×630 з alt; заголовок і опис прев’ю — свої на кожній сторінці', async ({
    page,
    request,
  }, testInfo) => {
    await page.goto('/');
    const meta = (sel: string) => page.locator(sel).first().getAttribute('content');
    const og = await meta('meta[property="og:image"]');
    expect(og).toMatch(/^https?:\/\/[^/]+\/images\/og\/default\.jpg$/);
    expect(await meta('meta[property="og:image:width"]')).toBe('1200');
    expect(await meta('meta[property="og:image:height"]')).toBe('630');
    expect(await meta('meta[property="og:image:type"]')).toBe('image/jpeg');
    expect(await meta('meta[property="og:title"]')).toBe(await page.title());
    expect(await meta('meta[property="og:image:alt"]')).toMatch(/^Майстерня AutoHex/);
    expect(await meta('meta[property="og:locale"]')).toBe('uk_UA');
    expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(await meta('meta[name="twitter:image"]')).toBe(og);

    // Файл справді віддається сайтом (шлях з og:image на поточному сервері).
    const res = await request.get(new URL(og ?? '', 'http://x').pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/jpeg');
    expect((await res.body()).length).toBeLessThanOrEqual(300 * 1024);

    // Прев’ю є й на інших сторінках, а заголовок і опис — саме цієї сторінки, не головної.
    await page.goto('/branches');
    expect(await meta('meta[property="og:image"]')).toBe(og);
    await page.goto('/services');
    expect(await meta('meta[property="og:image"]')).toBe(og);
    expect(await meta('meta[property="og:title"]')).toContain('Послуги і ціни');
    expect(await meta('meta[name="twitter:title"]')).toContain('Послуги і ціни');
    expect(await meta('meta[property="og:description"]')).toBe(
      await meta('meta[name="description"]'),
    );
    if (testInfo.project.name === 'desktop') {
      await page.goto('/images/og/default.jpg');
      await saveScreenshot(page, testInfo, 'PHOTOS', 'og-default', { fullPage: false });
    }
  });
});
