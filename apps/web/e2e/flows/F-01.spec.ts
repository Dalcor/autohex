import { expect, test } from '../fixtures';
import { saveScreenshot } from '../helpers/screens';
import {
  categorySection,
  categoryTabs,
  expectSectionAtTop,
  fetchCatalog,
  PRICE_FORMAT,
} from '../helpers/services';

/**
 * F-01. Перегляд послуг і цін → запис на конкретну послугу (M1 → M3).
 * Крок 5 (послуга вже обрана в майстрі, «Обрано 1: 900 ₴») перевіряє M3: майстра запису ще немає,
 * тут — що «Записатися» відкриває /booking?service=wheel-alignment-3d (D-106).
 */
test.describe('F-01 Перегляд послуг і цін → запис на послугу', () => {
  test.beforeEach(async ({ resetDb }) => {
    await resetDb();
  });

  test('F-01 головна → «Популярні послуги» → «Усі послуги» → таб «Ходова» → «Записатися» на розвал-сходження', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    // 1–2. Головна: популярні послуги з цінами (AC-M1-05).
    await page.goto('/');
    const popular = page.getByTestId('popular-services');
    await expect(popular.getByRole('link').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Популярні послуги' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'F-01-home');

    await page.getByRole('link', { name: 'Усі послуги і ціни' }).locator('visible=true').click();
    await expect(page).toHaveURL(/\/services$/);

    // 3. Таб «Ходова» → прокрутка до розділу, таб активний (AC-M1-03).
    const tab = categoryTabs(page).getByRole('link', { name: 'Ходова' });
    if (mobile) await tab.tap();
    else await tab.click();
    await expect(tab).toHaveAttribute('aria-current', 'true');
    await expectSectionAtTop(page, 'Ходова');
    await expect(categoryTabs(page).locator('[aria-current]')).toHaveCount(1);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'F-01-services', { fullPage: false });

    // 4–5. «Записатися» в рядку «Розвал-сходження 3D» (AC-M1-04).
    const row = categorySection(page, 'Ходова')
      .getByRole('listitem')
      .filter({ has: page.getByRole('heading', { name: 'Розвал-сходження 3D' }) });
    await expect(row).toContainText('900 ₴');
    const book = row.getByRole('link', { name: /^Записатися/ });
    await expect(book).toHaveAttribute('href', '/booking?service=wheel-alignment-3d');
    await book.click();
    // 5. Майстер на кроці «Філія», послуга вже обрана: панель «Обрано 1: 900 ₴» (AC-M1-04, M3).
    await expect(page).toHaveURL(/\/booking\?step=branch$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Філія');
    await expect(page.getByTestId('services-summary')).toHaveText(
      /^Обрано 1: 900\s₴, близько 45 хв$/,
    );
    await saveScreenshot(page, testInfo, 'M3', 'F-01-booking-service-chosen', {
      fullPage: !mobile,
    });
  });

  test('F-01 AC-M1-01 /services: усі 8 категорій і 20 послуг, ціна у форматі «1 200 ₴», «від 450 ₴» або «безкоштовно»', async ({
    page,
  }) => {
    await page.goto('/services');
    const catalog = await fetchCatalog(page);
    expect(catalog.categories).toHaveLength(8);
    expect(catalog.categories.flatMap((c) => c.services)).toHaveLength(20);

    const tabs = categoryTabs(page).getByRole('link');
    await expect(tabs).toHaveText(catalog.categories.map((c) => c.name));
    for (const category of catalog.categories) {
      const section = categorySection(page, category.name);
      const rows = section.getByRole('listitem');
      await expect(rows).toHaveCount(category.services.length);
      for (const [i, s] of category.services.entries()) {
        const row = rows.nth(i);
        await expect(row.getByRole('heading', { level: 3 })).toHaveText(s.name);
        const price = (await row.locator('p.tabular').innerText()).replace(/[  ]/g, ' ');
        expect(price, s.name).toMatch(PRICE_FORMAT);
        await expect(row.getByRole('link', { name: `Записатися: ${s.name}` })).toHaveAttribute(
          'href',
          `/booking?service=${s.slug}`,
        );
      }
    }
    // Ціни за роботу — під списком.
    await expect(page.getByText('Ціни за роботу. Запчастини — за чеком або ваші.')).toBeVisible();
    const free = categorySection(page, 'Діагностика')
      .getByRole('listitem')
      .filter({ hasText: 'Огляд і консультація майстра' });
    await expect(free).toContainText('безкоштовно');
    const oil = categorySection(page, 'ТО')
      .getByRole('listitem')
      .filter({ hasText: 'Заміна моторної оливи' });
    await expect(oil.locator('p.tabular')).toHaveText('від 450 ₴');
  });

  test('F-01 AC-M1-03 390 px: дотик до таба «Гальма» прокручує до «Гальма», таб — aria-current', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'AC про мобільну ширину 390 px');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/services');
    const tab = categoryTabs(page).getByRole('link', { name: 'Гальма' });
    await expect(categoryTabs(page).getByRole('link', { name: 'Діагностика' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await tab.tap();
    await expect(tab).toHaveAttribute('aria-current', 'true');
    await expectSectionAtTop(page, 'Гальма');
    await expect(categoryTabs(page).locator('[aria-current]')).toHaveCount(1);
    expect(new URL(page.url()).hash).toBe('#brakes');
    // Таби лишаються під шапкою після прокрутки (sticky).
    const header = await page.getByRole('banner').boundingBox();
    const tabsBox = await categoryTabs(page).boundingBox();
    expect(Math.abs(tabsBox!.y - (header!.y + header!.height))).toBeLessThanOrEqual(16);
  });

  test('F-01 AC-M1-05 головна: «Популярні послуги» — усі послуги з isPopular (4–6) з цінами', async ({
    page,
  }) => {
    await page.goto('/');
    const popular = await fetchCatalog(page).then((c) =>
      c.categories.flatMap((x) => x.services).filter((s) => s.isPopular),
    );
    expect(popular.length).toBeGreaterThanOrEqual(4);
    expect(popular.length).toBeLessThanOrEqual(6);

    const links = page.getByTestId('popular-services').getByRole('link');
    await expect(links).toHaveCount(popular.length);
    for (const [i, s] of popular.entries()) {
      await expect(links.nth(i)).toContainText(s.name);
      await expect(links.nth(i)).toHaveAttribute('href', `/booking?service=${s.slug}`);
      const text = (await links.nth(i).innerText()).replace(/[  ]/g, ' ');
      expect(text).toMatch(/(від )?\d{1,3}( \d{3})* ₴|безкоштовно/);
    }
  });
});
