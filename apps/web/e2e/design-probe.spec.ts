import { expect, test } from '@playwright/test';
import { expectNoHorizontalScroll, findSmallTapTargets } from './helpers/a11y';
import { saveScreenshot, screenshotPath } from './helpers/screens';

test.describe('Дизайн-проба', () => {
  test('AC-M0-02: кнопка запису, ціни і слоти в першому екрані, без горизонтальної прокрутки, зони ≥ 48', async ({
    page,
  }, testInfo) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);

    const cta = page.getByRole('main').getByRole('link', { name: /Записатися на ремонт/ });
    await expect(cta).toBeVisible();
    const box = await cta.boundingBox();
    const viewport = page.viewportSize();
    expect(
      box && viewport && box.y + box.height <= viewport.height,
      'CTA у першому екрані',
    ).toBeTruthy();
    await expect(cta).toHaveAttribute('href', '/booking');
    // Ціна роботи і всі рядки табло вільного часу — у першому екрані.
    const main = page.getByRole('main');
    await expect(main.getByText(/700\u202f₴/).first()).toBeInViewport();
    const slots = main
      .getByRole('heading', { name: 'Найближчий вільний час' })
      .locator('xpath=following-sibling::ul[1]')
      .getByRole('link');
    await expect(slots).toHaveCount(3);
    for (const slot of await slots.all()) {
      await expect(slot).toBeInViewport({ ratio: 1 });
    }

    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);

    await saveScreenshot(page, testInfo, 'design-probe', 'home-first-screen', { fullPage: false });
    await saveScreenshot(page, testInfo, 'design-probe', 'home-full');
  });

  test('AC-M0-11: рядок філій у герої — кількість з даних, райони ведуть на карту', async ({
    page,
  }) => {
    await page.goto('/');
    const line = page.getByRole('main').locator('p', { hasText: 'в Києві:' });
    await expect(line).toContainText('3 філії в Києві:');
    for (const name of ['Оболонь', 'Позняки', 'Теремки']) {
      await expect(line.getByRole('link', { name: new RegExp(`^${name}:`) })).toHaveAttribute(
        'href',
        /google\.com\/maps\/search\/\?api=1&query=50\.\d+,30\.\d+/,
      );
    }
  });

  test('AC-M0-08: швидкий запис рахує роботу і передає вибір у майстер', async ({
    page,
  }, testInfo) => {
    await page.goto('/#book');
    const form = page.getByRole('form', { name: 'Запис за хвилину' });
    await expect(form).toBeInViewport();
    await form.getByText('Позняки', { exact: true }).click();
    await form.getByText('Гальмівні колодки').click();
    await form.getByText('Заміна оливи').click();
    await expect(form).toContainText('Робота від 1\u202f150\u202f₴, близько 1 год 15 хв');
    await expect(form.getByRole('link', { name: /Обрати час/ })).toHaveAttribute(
      'href',
      '/booking?branch=pozniaky&service=brake-pads-front&service=oil-change',
    );
    expect(await findSmallTapTargets(page)).toEqual([]);
    // Липка шапка не повинна перекривати знімок секції.
    await page
      .locator('header')
      .first()
      .evaluate((el) => (el.style.visibility = 'hidden'));
    await form.scrollIntoViewIfNeeded();
    await page.locator('#book').screenshot({
      path: screenshotPath(testInfo, 'design-probe', 'home-quick-booking'),
      animations: 'disabled',
    });
  });

  test('AC-M0-07: кирилиця рендериться обраними шрифтами', async ({ page }, testInfo) => {
    await page.goto('/design-system');
    await page.evaluate(() => document.fonts.ready);

    const families = await page.evaluate(() => ({
      onest: getComputedStyle(document.querySelector('[data-testid="cyrillic-onest"]')!).fontFamily,
      unbounded: getComputedStyle(document.querySelector('[data-testid="cyrillic-unbounded"]')!)
        .fontFamily,
    }));
    expect(families.onest).toMatch(/Onest/i);
    expect(families.unbounded).toMatch(/Unbounded/i);

    // Шрифти з subsets: ['cyrillic'] мають завантажитись саме для кириличних гліфів.
    const loaded = await page.evaluate(() =>
      Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => `${f.family} ${f.unicodeRange}`),
    );
    expect(
      loaded.some((f) => /Onest/i.test(f) && /U\+400-45F/i.test(f) && /U\+490-491/i.test(f)),
      'Onest cyrillic',
    ).toBeTruthy();
    expect(
      loaded.some((f) => /Unbounded/i.test(f) && /U\+400-45F/i.test(f) && /U\+490-491/i.test(f)),
      'Unbounded cyrillic',
    ).toBeTruthy();

    await page.getByTestId('cyrillic-onest').scrollIntoViewIfNeeded();
    await page.locator('section', { has: page.getByTestId('cyrillic-onest') }).screenshot({
      path: screenshotPath(testInfo, 'design-probe', 'cyrillic-check'),
      animations: 'disabled',
    });
  });

  test('вітрина компонентів', async ({ page }, testInfo) => {
    await page.goto('/design-system');
    await page.evaluate(() => document.fonts.ready);
    await expectNoHorizontalScroll(page);
    await saveScreenshot(page, testInfo, 'design-probe', 'components');
  });

  test('мобільне меню: відкривається, Escape закриває і повертає фокус', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'меню лише на мобільному');
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'Відкрити меню' });
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('link', { name: 'Послуги і ціни' })).toBeVisible();
    expect(await findSmallTapTargets(page)).toEqual([]);
    await saveScreenshot(page, testInfo, 'design-probe', 'mobile-menu', { fullPage: false });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
