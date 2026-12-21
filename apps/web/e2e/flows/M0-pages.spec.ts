import { apiMessages } from '@autohex/contracts';
import { PAGE_ERROR_TEXT } from '../../src/components/site/page-error-text';
import { expect, test } from '../fixtures';
import { TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot } from '../helpers/screens';

/** Сторінки й інфраструктура M0, що не входять у F-07/F-08: шапка, /privacy, error.tsx, rewrite /api. */
test.describe('M0 сторінки і платформа', () => {
  test('AC-M0-02 «Записатися» в шапці і «Записатися на ремонт» у першому екрані ведуть на /booking', async ({
    page,
  }) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await expect(
      page.getByRole('banner').getByRole('link', { name: 'Записатися', exact: true }),
    ).toHaveAttribute('href', '/booking');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' }),
    ).toHaveAttribute('href', '/booking');
  });

  test('AC-M0-10 симптом «Скрипить під час гальмування» веде на запис огляду з цим симптомом', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Скрипить під час гальмування' }),
    ).toHaveAttribute('href', '/booking?service=diagnostics-general&symptom=brake-squeal');
  });

  test('AC-M0-07 document.fonts.check: кирилиця «ґєії’» — шрифтом Onest, не системним', async ({
    page,
  }) => {
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const result = await page.evaluate(async () => {
      const family = getComputedStyle(document.body).fontFamily.split(',')[0]!.trim();
      const text = 'ґєії’';
      // Чи є для кожної літери вже завантажений файл Onest, що її покриває (тобто не fallback).
      const inRange = (cp: number, range: string) =>
        range.split(',').some((r) => {
          const [a, b] = r.trim().replace('U+', '').split('-');
          const lo = parseInt(a!, 16);
          return cp >= lo && cp <= (b ? parseInt(b, 16) : lo);
        });
      const loaded = Array.from(document.fonts).filter(
        (f) => f.family.replace(/"/g, '') === family && f.status === 'loaded',
      );
      const uncovered = [...text].filter(
        (ch) => !loaded.some((f) => inRange(ch.codePointAt(0)!, f.unicodeRange)),
      );
      // Підмножини Google Fonts перекриваються (ґ є і в cyrillic, і в cyrillic-ext), тому check()
      // повертає true лише коли завантажені всі файли з цим діапазоном — довантажуємо їх (D-038).
      await document.fonts.load(`16px ${family}`, text);
      return { family, uncovered, check: document.fonts.check(`16px ${family}`, text) };
    });
    expect(result.family).toBe('Onest');
    expect(result.uncovered).toEqual([]);
    expect(result.check).toBe(true);
  });

  test('/privacy: шаблон позначено «потребує перевірки юристом», є розділи про дані й права', async ({
    page,
  }, testInfo) => {
    const res = await page.goto('/privacy');
    expect(res?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Політика конфіденційності');
    await expect(page.getByTestId('legal-review-note')).toContainText('потребує перевірки юристом');
    // Зміст видно на всіх ширинах, зокрема на телефоні.
    const toc = page.getByRole('navigation', { name: 'Розділи' });
    await expect(toc).toBeVisible();
    await expect(toc.getByRole('link', { name: 'Ваші права' })).toHaveAttribute('href', '#rights');
    for (const h of ['Які дані ми збираємо', 'Скільки зберігаємо', 'Ваші права', 'Як звернутися']) {
      await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible();
    }
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M0', 'privacy');
  });

  test('підвал веде на /privacy', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('contentinfo').getByRole('link', { name: 'Політика конфіденційності' }),
    ).toHaveAttribute('href', '/privacy');
  });

  test('error.tsx: сторінка, що впала, показує людський текст і повтор, без технічних деталей', async ({
    page,
  }, testInfo) => {
    await page.goto('/design-system/error-preview');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Сторінка не завантажилась');
    await expect(main).toContainText(PAGE_ERROR_TEXT);
    await expect(main.getByRole('button', { name: 'Спробувати ще раз' })).toBeVisible();
    await expect(main.getByRole('link', { name: 'На головну' })).toHaveAttribute('href', '/');
    expect(await visibleText(main)).not.toMatch(TECH_WORDS);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M0', 'error-page');
  });

  test('вітрина: нові компоненти на місці', async ({ page }, testInfo) => {
    await page.goto('/design-system');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByRole('combobox', { name: 'Марка' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Що відбувається з авто/ })).toBeVisible();
    await expect(page.getByText('0 / 500')).toBeVisible();
    const consent = page.getByRole('checkbox').first();
    await expect(
      page.getByRole('link', { name: 'Політика конфіденційності' }).first(),
    ).toBeVisible();
    await consent.click();
    await expect(consent).toHaveAttribute('data-state', 'checked');
    for (const s of ['Нова', 'Підтверджена', 'В роботі', 'Виконана', 'Скасована']) {
      await expect(page.getByText(s, { exact: true })).toBeVisible();
    }
    await expect(page.getByTestId('api-health').getByText('Сервер записів')).toBeVisible();

    await page.getByRole('combobox', { name: 'Марка' }).click();
    await page.getByRole('option', { name: 'Skoda' }).click();
    await expect(page.getByRole('combobox', { name: 'Марка' })).toContainText('Skoda');
    // Підказка моделі узгоджена з обраною маркою.
    await expect(page.getByRole('textbox', { name: 'Модель' })).toHaveAttribute(
      'placeholder',
      'Напр. Octavia',
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await saveScreenshot(page, testInfo, 'M0', 'design-system');
  });

  test('rewrite /api/* веде на API з того самого origin', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.status()).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'ok' });
    const missing = await request.get('/api/nema-takoho');
    expect(missing.status()).toBe(404);
    expect(await missing.json()).toEqual({ code: 'NOT_FOUND', message: apiMessages.notFound });
  });

  test('тестова інфраструктура: resetDb, freezeTime, readMail', async ({
    page,
    resetDb,
    freezeTime,
    readMail,
  }) => {
    await resetDb();
    expect(await readMail()).toEqual([]);
    await freezeTime();
    await page.goto('/design-system');
    expect(await page.evaluate(() => new Date().toISOString())).toBe('2027-01-13T07:10:00.000Z');
  });
});
