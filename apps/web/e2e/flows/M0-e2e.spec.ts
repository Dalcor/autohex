import AxeBuilder from '@axe-core/playwright';
import { apiMessages } from '@autohex/contracts';
import type { Page } from '@playwright/test';
import { MutationObserver, onlineManager } from '@tanstack/react-query';
import { makeQueryClient } from '../../src/components/providers/query-provider';
import { apiFetch, ApiRequestError } from '../../src/lib/api';
import { PAGE_ERROR_TEXT } from '../../src/components/site/page-error-text';
import { expect, test } from '../fixtures';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, TECH_WORDS, visibleText } from '../helpers/dom';
import { saveScreenshot, screenshotPath } from '../helpers/screens';

/**
 * Доповнення e2e-тестера до F-07/F-08 (M0, коло e2e-r1): справжній offline, повтор після нього,
 * компактність і мова помилок, робота кожного посилання/кнопки на головній, 404 і error.tsx,
 * мобільне меню повністю (закриття хрестиком, пункт, пастка фокусу, axe), десктопна шапка, /privacy-зміст.
 * Межі D-031: відкриття майстра й дані героя з API — у M2/M3; тут лише адреси переходів.
 */

/** Латиниця в тексті, що бачить клієнт (помилки мають бути українською). */
const LATIN_WORD = /[A-Za-z]{3,}/;

async function seriousAxe(page: Page, include?: string): Promise<string[]> {
  const builder = new AxeBuilder({ page });
  if (include) builder.include(include);
  const { violations } = await builder.analyze();
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Що бачить клієнт у помилці: людська мова, без кодів, JSON, англійських слів; 1–2 речення. */
async function expectHumanError(text: string): Promise<void> {
  expect(text).not.toMatch(TECH_LEAK);
  expect(text).not.toMatch(LATIN_WORD);
  const sentences = text
    .replace('Спробувати ще раз', '')
    .split(/[.!?]/)
    .map((s) => s.trim())
    .filter(Boolean);
  expect(sentences.length, `речень у помилці: «${text}»`).toBeLessThanOrEqual(2);
}

/** Усі шляхи, на які в M0 можуть вести внутрішні посилання (сторінки M1–M3 ще 404 — D-031). */
const ALLOWED_INTERNAL = ['/', '/booking', '/services', '/branches', '/privacy'];

test.describe('F-07 помилки — доповнення e2e', () => {
  test('F-07 offline: справжнє вимкнення мережі → «немає з’єднання», після відновлення повтор показує дані', async ({
    page,
    context,
  }, testInfo) => {
    // Спершу помилка 500, щоб мати кнопку повтору на вже відкритій сторінці.
    await page.route('**/api/health', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }),
    );
    await page.goto('/design-system');
    const block = page.getByTestId('api-health');
    await expect(block.getByRole('alert')).toContainText(apiMessages.loadFailed, {
      timeout: 15_000,
    });
    await page.unroute('**/api/health');

    await context.setOffline(true);
    await block.getByRole('button', { name: 'Спробувати ще раз' }).click();
    const alert = block.getByRole('alert');
    // Знімок того, що клієнт бачить через 5 с без мережі (доказ для звіту, хоч би яким був стан).
    await page.waitForTimeout(5_000);
    await page.evaluate(() => document.fonts.ready);
    await block.scrollIntoViewIfNeeded();
    await page.locator('section', { has: block }).screenshot({
      path: screenshotPath(testInfo, 'M0', 'F-07-error-offline'),
      animations: 'disabled',
    });
    await expect(alert, 'без мережі клієнт бачить пояснення, а не вічний скелетон').toContainText(
      apiMessages.network,
      { timeout: 10_000 },
    );
    await expectHumanError(await visibleText(alert));
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);

    const box = await alert.boundingBox();
    expect(box?.height, 'інлайн-блок, а не на весь екран').toBeLessThan(240);

    await context.setOffline(false);
    // Мережа повернулась — запит повторюється сам, без кнопки (refetchOnReconnect, D-090).
    await expect(block.getByText('Сервер записів')).toBeVisible({ timeout: 15_000 });
    await expect(block.getByText('База даних')).toBeVisible();
    await expect(block.getByRole('alert')).toHaveCount(0);
  });

  test('F-07 500: текст помилки — людський, компактний, axe без serious/critical, зони ≥ 48', async ({
    page,
  }) => {
    await page.route('**/api/health', (route) =>
      route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'INTERNAL', message: 'Internal Server Error' }),
      }),
    );
    await page.goto('/design-system');
    const alert = page.getByTestId('api-health').getByRole('alert');
    await expect(alert).toContainText(apiMessages.loadFailed, { timeout: 15_000 });
    await expectHumanError(await visibleText(alert));
    expect(await page.locator('body').innerHTML()).not.toContain('Internal Server Error');
    const box = await alert.boundingBox();
    expect(box?.height).toBeLessThan(240);
    expect(await seriousAxe(page, '[data-testid="api-health"]')).toEqual([]);
    expect(await findSmallTapTargets(page)).toEqual([]);
    await expectNoHorizontalScroll(page);
  });

  test('F-07 завантаження: скелетон тих самих розмірів, що й дані (без стрибка висоти)', async ({
    page,
  }, testInfo) => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    await page.route('**/api/health', async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/design-system');
    const block = page.getByTestId('api-health');
    await expect(block.locator('ul[aria-hidden="true"] li')).toHaveCount(2);
    const loadingHeight = (await block.boundingBox())?.height ?? 0;
    await block.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    await page.locator('section', { has: block }).screenshot({
      path: screenshotPath(testInfo, 'M0', 'F-07-loading'),
      animations: 'disabled',
    });
    release();
    await expect(block.getByText('Сервер записів')).toBeVisible();
    const loadedHeight = (await block.boundingBox())?.height ?? 0;
    expect(Math.abs(loadedHeight - loadingHeight)).toBeLessThanOrEqual(8);
  });

  test('F-07 404: «На головну» і «Записатися на ремонт» працюють, шапка і підвал на місці', async ({
    page,
  }) => {
    await page.goto('/nema-takoi');
    const main = page.getByRole('main');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    await main.getByRole('link', { name: 'На головну' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ремонт авто');

    await page.goto('/nema-takoi');
    await page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' }).click();
    await expect(page).toHaveURL(/\/booking$/);
  });

  test('F-07 error.tsx: повтор не ламає сторінку, «На головну» веде на головну, axe і зони ≥ 48', async ({
    page,
  }) => {
    await page.goto('/design-system/error-preview');
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1 })).toHaveText('Сторінка не завантажилась');
    await expectHumanError(PAGE_ERROR_TEXT);
    await expectNoHorizontalScroll(page);
    expect(await findSmallTapTargets(page)).toEqual([]);
    expect(await seriousAxe(page)).toEqual([]);

    // Вітрина падає завжди, тож після повтору знову має бути той самий людський екран, а не біла сторінка.
    await main.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1, name: 'Сторінка не завантажилась' }),
    ).toBeVisible();
    expect(await visibleText(page.locator('body'))).not.toMatch(TECH_WORDS);

    await page.getByRole('main').getByRole('link', { name: 'На головну' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Ремонт авто');
  });
});

test.describe('F-08 навігація — доповнення e2e', () => {
  test('F-08 мобільне меню: хрестик закриває, пункт веде на сторінку і закриває меню, фокус у меню, axe', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'кнопка меню є лише на мобільній ширині');
    await page.setViewportSize({ width: 360, height: 780 });
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    const trigger = page.getByRole('button', { name: 'Відкрити меню' });

    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    expect(await seriousAxe(page)).toEqual([]);
    await expectNoHorizontalScroll(page);
    await expect(dialog.getByRole('link', { name: /^\+?38|0\d\d/ })).toHaveAttribute(
      'href',
      /^tel:/,
    );
    await saveScreenshot(page, testInfo, 'M0', 'F-08-menu', { fullPage: false });

    // Пастка фокусу: 10 Tab не виводять фокус за межі меню.
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
    }

    await dialog.getByRole('button', { name: 'Закрити меню' }).click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await page.getByRole('dialog').getByRole('link', { name: 'Записатися на ремонт' }).click();
    // Майстер (M3) одразу ставить крок у адресу: новий запис починається з «Філія».
    await expect(page).toHaveURL(/\/booking\?step=branch$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.goto('/');
    await page.getByRole('button', { name: 'Відкрити меню' }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Філії' }).click();
    await expect(page).toHaveURL(/\/branches$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('F-08 десктоп: навігація в шапці, телефон, без кнопки меню', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'лише десктопна шапка');
    await page.goto('/');
    const banner = page.getByRole('banner');
    const nav = banner.getByRole('navigation', { name: 'Основна навігація' });
    await expect(nav.getByRole('link', { name: 'Послуги і ціни' })).toHaveAttribute(
      'href',
      '/services',
    );
    await expect(nav.getByRole('link', { name: 'Філії' })).toHaveAttribute('href', '/branches');
    await expect(banner.locator('a[href^="tel:"]')).toBeVisible();
    await expect(banner.getByRole('button', { name: 'Відкрити меню' })).toBeHidden();
    await banner.getByRole('link', { name: 'AutoHex — на головну' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('F-08 клавіатура: перший Tab — на логотип, фокус видно (outline)', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      const s = getComputedStyle(el);
      return {
        label: el.getAttribute('aria-label') ?? el.textContent?.trim(),
        outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0,
        shadow: s.boxShadow !== 'none',
      };
    });
    expect(focused.label).toMatch(/AutoHex|Перейти/);
    expect(focused.outline || focused.shadow, 'видимий фокус').toBe(true);
  });
});

test.describe('M0 головна — кожне посилання і кнопка', () => {
  test('головна: усі посилання ведуть на відомі сторінки або tel:/карту, зовнішні — у новій вкладці', async ({
    page,
  }) => {
    await page.goto('/');
    const links = await page.locator('a[href]').evaluateAll((els) =>
      els.map((a) => ({
        href: a.getAttribute('href')!,
        target: a.getAttribute('target'),
        rel: a.getAttribute('rel'),
        text: ((a as HTMLElement).innerText || a.getAttribute('aria-label') || '').trim(),
      })),
    );
    expect(links.length).toBeGreaterThan(15);
    const bad: string[] = [];
    for (const l of links) {
      if (!l.text) bad.push(`без назви: ${l.href}`);
      if (l.href.startsWith('tel:')) {
        if (!/^tel:\+380\d{9}$/.test(l.href)) bad.push(`телефон: ${l.href}`);
        continue;
      }
      if (/^https?:\/\//.test(l.href)) {
        if (!l.href.includes('google.com/maps')) bad.push(`зовнішнє: ${l.href}`);
        if (l.target !== '_blank' || !l.rel?.includes('noopener'))
          bad.push(`без _blank: ${l.href}`);
        continue;
      }
      const url = new URL(l.href, 'http://x');
      if (!ALLOWED_INTERNAL.includes(url.pathname)) bad.push(`невідомий шлях: ${l.href}`);
    }
    expect(bad).toEqual([]);
  });

  test('головна: «Записатися на ремонт», рядок слоту, прайс і симптом — клік переходить за адресою', async ({
    page,
  }) => {
    const main = () => page.getByRole('main');
    // Посилання веде в майстер з параметрами; майстер (M3) замінює їх на крок, з якого почати.
    const cases: { name: string | RegExp; href: RegExp; step: string }[] = [
      { name: 'Записатися на ремонт', href: /^\/booking$/, step: 'branch' },
      {
        name: /^Позняки\s*(сьогодні|завтра)/,
        href: /^\/booking\?branch=pozniaky&slot=/,
        step: 'services',
      },
      { name: /Заміна моторної оливи/, href: /^\/booking\?service=oil-change$/, step: 'branch' },
      {
        name: 'Скрипить під час гальмування',
        href: /^\/booking\?service=diagnostics-general&symptom=brake-squeal$/,
        step: 'branch',
      },
    ];
    for (const c of cases) {
      await page.goto('/');
      const link = main().getByRole('link', { name: c.name }).first();
      await expect(link).toHaveAttribute('href', c.href);
      await link.click();
      await expect(page).toHaveURL(new RegExp(`/booking\\?step=${c.step}$`));
    }
  });

  test('головна: «Запис за хвилину» — порожній стан, вибір і зняття, клавіатура', async ({
    page,
  }) => {
    await page.goto('/#book');
    const form = page.getByRole('form', { name: 'Запис за хвилину' });
    const choose = form.getByRole('link', { name: 'Обрати час' });
    await expect(form).toContainText('Ціну порахуємо, щойно оберете послугу.');
    await expect(choose).toHaveAttribute('href', '/booking');

    await form.getByText('Не знаю, потрібен огляд').click();
    await expect(form).toContainText('Огляд безкоштовний, близько 20 хв');
    await form.getByText('Не знаю, потрібен огляд').click();
    await expect(form).toContainText('Ціну порахуємо, щойно оберете послугу.');

    // Клавіатура: Tab до філії, стрілка змінює вибір, пробіл відмічає послугу.
    await form.getByRole('radio').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(form.getByRole('radio').nth(1)).toBeChecked();
    await form.getByRole('checkbox').first().focus();
    await page.keyboard.press('Space');
    await expect(form.getByRole('checkbox').first()).toBeChecked();
    await expect(choose).toHaveAttribute('href', /branch=pozniaky&service=/);
    await choose.click();
    await expect(page).toHaveURL(/\/booking\?step=time$/);
  });

  test('без помилок у консолі браузера на /, /privacy, 404', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 160));
    });
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 160)));
    for (const p of ['/', '/privacy']) {
      await page.goto(p);
      await page.evaluate(() => document.fonts.ready);
    }
    // 404-ресурс документа браузер логує сам — його не рахуємо.
    await page.goto('/nema-takoi');
    expect(errors.filter((e) => !/404|Not Found/.test(e))).toEqual([]);
  });
});

test.describe('M0 /privacy — доповнення e2e', () => {
  test('/privacy: пункт змісту прокручує до розділу, заголовок не під липкою шапкою', async ({
    page,
  }) => {
    await page.goto('/privacy');
    await page
      .getByRole('navigation', { name: 'Розділи' })
      .getByRole('link', { name: 'Ваші права' })
      .click();
    await expect(page).toHaveURL(/#rights$/);
    const heading = page.getByRole('heading', { level: 2, name: 'Ваші права' });
    await expect(heading).toBeInViewport();
    const headerBottom = (await page.getByRole('banner').boundingBox())!;
    const h = (await heading.boundingBox())!;
    expect(h.y, 'заголовок не перекрито шапкою').toBeGreaterThanOrEqual(
      headerBottom.y + headerBottom.height - 1,
    );
  });
});

test.describe('F-07 мутація без мережі — доповнення e2e (коло 3)', () => {
  /**
   * Форм із мутаціями в M0 ще немає (з’являться в M3), тому перевіряємо саму платформу: справжній
   * makeQueryClient і apiFetch, onlineManager у стані «немає мережі». Кнопка показує «Надсилаємо…»,
   * поки мутація pending; на паузі вона була б pending вічно.
   */
  async function runOfflineMutation(networkMode?: 'online' | 'always') {
    const client = makeQueryClient();
    if (networkMode) client.setMutationDefaults(['probe'], { networkMode });
    const observer = new MutationObserver(client, {
      mutationKey: ['probe'],
      mutationFn: (body: { name: string }) =>
        apiFetch('/appointments', { method: 'POST', body: JSON.stringify(body) }),
    });
    onlineManager.setOnline(false);
    try {
      void observer.mutate({ name: 'Олена' }).catch(() => undefined);
      const deadline = Date.now() + 3_000;
      while (observer.getCurrentResult().status === 'pending' && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
      }
      return observer.getCurrentResult();
    } finally {
      onlineManager.setOnline(true);
    }
  }

  test('F-07 мутація без мережі: за ≤ 3 с помилка «Немає з’єднання…», а не вічне «Надсилаємо…»', async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'перевірка платформи без браузера — один раз');
    const result = await runOfflineMutation();
    expect(result.isPaused).toBe(false);
    expect(result.status).toBe('error');
    expect(result.error).toBeInstanceOf(ApiRequestError);
    expect((result.error as ApiRequestError).code).toBe('NETWORK');
    expect(result.error?.message).toBe(apiMessages.network);
    await expectHumanError(result.error!.message);
  });

  test('F-07 контроль: з networkMode online та сама мутація стала б на паузу (тест чутливий до D-042)', async ({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'перевірка платформи без браузера — один раз');
    const result = await runOfflineMutation('online');
    expect(result.isPaused).toBe(true);
    expect(result.status).toBe('pending');
  });
});
