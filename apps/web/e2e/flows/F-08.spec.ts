import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';

/**
 * F-08. Мобільна навігація і доступність (M0).
 * /branches і /booking з’являться в M2–M3; кожен з цих модулів додає свою сторінку в PUBLIC_PAGES.
 * Сторінки з даними API перевіряються після завантаження (networkidle), а не на скелетоні.
 */
const PUBLIC_PAGES = ['/', '/services', '/privacy', '/design-system', '/nema-takoi'] as const;

test.describe('F-08 Мобільна навігація і доступність', () => {
  test('F-08 AC-M0-06 меню: кнопка 48×48, пункти навігації, Escape закриває і повертає фокус', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'кнопка меню є лише на мобільній ширині');
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');
    const trigger = page.getByRole('button', { name: 'Відкрити меню' });
    const box = await trigger.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(48);
    expect(box?.height).toBeGreaterThanOrEqual(48);

    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('link', { name: 'Послуги і ціни' })).toHaveAttribute(
      'href',
      '/services',
    );
    await expect(dialog.getByRole('link', { name: 'Філії' })).toHaveAttribute('href', '/branches');
    await expect(dialog.getByRole('link', { name: /Записатися/ })).toHaveAttribute(
      'href',
      '/booking',
    );
    expect(await findSmallTapTargets(page)).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  for (const path of PUBLIC_PAGES) {
    test(`F-08 AC-M0-01 ${path}: без горизонтальної прокрутки, зони натискання ≥ 48×48`, async ({
      page,
    }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      await expectNoHorizontalScroll(page);
      expect(await findSmallTapTargets(page)).toEqual([]);
    });

    test(`F-08 axe ${path}: 0 порушень рівня serious/critical`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts.ready);
      const { violations } = await new AxeBuilder({ page }).analyze();
      const serious = violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
      expect(serious).toEqual([]);
    });
  }
});
