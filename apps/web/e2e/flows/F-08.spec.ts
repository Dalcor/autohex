import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import {
  chooseBranch,
  chooseSlot,
  checkService,
  expectStep,
  fillDetails,
  OLENA,
  primary,
} from '../helpers/booking';
import type { Page } from '@playwright/test';

async function seriousViolations(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/**
 * F-08. Мобільна навігація і доступність (M0). /booking (M3) — і як сторінка, і кожен крок майстра окремо.
 * Сторінки з даними API перевіряються після завантаження (networkidle), а не на скелетоні.
 */
const PUBLIC_PAGES = [
  '/',
  '/services',
  '/branches',
  '/booking',
  '/privacy',
  '/design-system',
  '/nema-takoi',
] as const;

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
      expect(await seriousViolations(page)).toEqual([]);
    });
  }

  test('F-08 AC-M0-01 /booking: кожен крок майстра і сторінка успіху — axe, прокрутка, зони ≥ 48×48', async ({
    page,
    resetDb,
    freezeTime,
  }) => {
    await resetDb();
    await freezeTime();
    const check = async () => {
      await page.evaluate(() => document.fonts.ready);
      // Кольори кнопок змінюються з переходом 150 мс — axe міряє контраст після нього.
      await page.waitForTimeout(300);
      await expectNoHorizontalScroll(page);
      expect(await findSmallTapTargets(page)).toEqual([]);
      expect(await seriousViolations(page)).toEqual([]);
    };
    await page.goto('/booking');
    await expectStep(page, 'branch', 'Філія');
    await chooseBranch(page, 'AutoHex Оболонь');
    await check();
    await primary(page).click();
    await expectStep(page, 'services', 'Послуги');
    await checkService(page, /Заміна моторної оливи/);
    await check();
    await primary(page).click();
    await expectStep(page, 'time', 'Дата і час');
    await chooseSlot(page, '2027-01-14', '10:00');
    await check();
    await primary(page).click();
    await expectStep(page, 'details', 'Авто і контакти');
    await primary(page).click(); // помилки під полями теж мають бути доступні
    await expect(page.getByText('Вкажіть ім’я')).toBeVisible();
    await check();
    await fillDetails(page, OLENA);
    await primary(page).click();
    await expectStep(page, 'review', 'Перевірка');
    await check();
    await primary(page, 'Підтвердити запис').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ви записані');
    await check();
  });
});
