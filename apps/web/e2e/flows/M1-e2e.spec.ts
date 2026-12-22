import AxeBuilder from '@axe-core/playwright';
import { apiMessages } from '@autohex/contracts';
import type { Locator, Page, TestInfo } from '@playwright/test';
import pg from 'pg';
import { expect, test } from '../fixtures';
import { expectWizardWith } from '../helpers/booking';
import { expectNoHorizontalScroll, findSmallTapTargets } from '../helpers/a11y';
import { TECH_LEAK, visibleText } from '../helpers/dom';
import { saveScreenshot, screenshotPath } from '../helpers/screens';
import { categorySection, categoryTabs, expectSectionAtTop } from '../helpers/services';

/**
 * M1 «Послуги і ціни» — перевірка e2e-тестера (docs/reviews/M1/e2e-r1.md).
 * Доповнює F-01.spec.ts, F-07.spec.ts і M1-services.spec.ts тим, чого там немає:
 * сид з docs/spec.md як незалежний еталон (назва → ціна → тривалість → slug), перехід кожною «Записатися»,
 * AC-M1-02 через базу, offline через context.setOffline, a11y/axe/зони ≥ 48 у кожному стані, мобільне меню на /services.
 */

/** Сид із docs/spec.md, розділ M1 (slug — з apps/api/src/seed/services.ts). Еталон не з API, щоб ловити розбіжність. */
const SEED: { category: string; name: string; price: string; duration: string; slug: string }[] = [
  {
    category: 'Діагностика',
    name: 'Комп’ютерна діагностика двигуна',
    price: '600 ₴',
    duration: '30 хв',
    slug: 'engine-diagnostics',
  },
  {
    category: 'Діагностика',
    name: 'Діагностика ходової частини',
    price: '400 ₴',
    duration: '30 хв',
    slug: 'suspension-diagnostics',
  },
  {
    category: 'Діагностика',
    name: 'Перевірка авто перед купівлею',
    price: '1 500 ₴',
    duration: '1 год 30 хв',
    slug: 'pre-purchase-inspection',
  },
  {
    category: 'Діагностика',
    name: 'Огляд і консультація майстра',
    price: 'безкоштовно',
    duration: '20 хв',
    slug: 'diagnostics-general',
  },
  {
    category: 'ТО',
    name: 'Заміна моторної оливи і масляного фільтра',
    price: 'від 450 ₴',
    duration: '30 хв',
    slug: 'oil-change',
  },
  {
    category: 'ТО',
    name: 'Заміна салонного фільтра',
    price: '200 ₴',
    duration: '15 хв',
    slug: 'cabin-filter',
  },
  {
    category: 'ТО',
    name: 'Планове ТО (оливи, фільтри, огляд)',
    price: 'від 1 800 ₴',
    duration: '2 год',
    slug: 'scheduled-maintenance',
  },
  {
    category: 'Гальма',
    name: 'Заміна передніх гальмівних колодок',
    price: '700 ₴',
    duration: '45 хв',
    slug: 'brake-pads-front',
  },
  {
    category: 'Гальма',
    name: 'Заміна дисків і колодок (одна вісь)',
    price: '1 400 ₴',
    duration: '1 год 30 хв',
    slug: 'brake-discs-pads',
  },
  {
    category: 'Гальма',
    name: 'Заміна гальмівної рідини',
    price: '700 ₴',
    duration: '45 хв',
    slug: 'brake-fluid',
  },
  {
    category: 'Ходова',
    name: 'Розвал-сходження 3D',
    price: '900 ₴',
    duration: '45 хв',
    slug: 'wheel-alignment-3d',
  },
  {
    category: 'Ходова',
    name: 'Заміна амортизатора (1 шт.)',
    price: 'від 800 ₴',
    duration: '1 год',
    slug: 'shock-absorber',
  },
  {
    category: 'Шини',
    name: 'Шиномонтаж комплекту R13–R16',
    price: '800 ₴',
    duration: '45 хв',
    slug: 'tire-fitting-r13-r16',
  },
  {
    category: 'Шини',
    name: 'Шиномонтаж комплекту R17–R19',
    price: '1 200 ₴',
    duration: '1 год',
    slug: 'tire-fitting-r17-r19',
  },
  {
    category: 'Кондиціонер',
    name: 'Заправка кондиціонера',
    price: '1 200 ₴',
    duration: '45 хв',
    slug: 'ac-refill',
  },
  {
    category: 'Кондиціонер',
    name: 'Антибактеріальна обробка системи',
    price: '600 ₴',
    duration: '30 хв',
    slug: 'ac-disinfection',
  },
  {
    category: 'Електрика',
    name: 'Заміна акумулятора',
    price: '250 ₴',
    duration: '20 хв',
    slug: 'battery-replacement',
  },
  {
    category: 'Кузов і фарбування',
    name: 'Фарбування одного елемента',
    price: 'від 4 500 ₴',
    duration: '8 год',
    slug: 'panel-painting',
  },
  {
    category: 'Кузов і фарбування',
    name: 'Видалення вм’ятин без фарбування (PDR)',
    price: 'від 800 ₴',
    duration: '1 год',
    slug: 'pdr-dent-removal',
  },
  {
    category: 'Кузов і фарбування',
    name: 'Полірування кузова',
    price: 'від 3 500 ₴',
    duration: '4 год',
    slug: 'body-polishing',
  },
];
const CATEGORIES = [...new Set(SEED.map((s) => s.category))];

const nbsp = (s: string) => s.replace(/[  ]/g, ' ').trim();

/** Латинські слова в тексті помилки (бренд і позначки шин тут не трапляються). */
const LATIN_WORD = /[A-Za-z]{2,}/;

/** Помилка людською мовою: без Error, кодів, JSON, англійських слів; компактна. */
async function expectHumanError(alert: Locator): Promise<void> {
  const text = await visibleText(alert);
  expect(text, 'технічні сліди в тексті помилки').not.toMatch(TECH_LEAK);
  expect(text, 'англійські слова в тексті помилки').not.toMatch(LATIN_WORD);
  expect((await alert.boundingBox())!.height, 'помилка компактна').toBeLessThan(200);
}

/** Сторінка в поточному стані: без горизонтальної прокрутки, зони ≥ 48, axe без serious/critical. */
async function expectAccessible(page: Page): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await expectNoHorizontalScroll(page);
  expect(await findSmallTapTargets(page), 'зони натискання < 48×48').toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(serious, 'axe serious/critical').toEqual([]);
}

/** Тримає GET /api/services, поки тест не відпустить. */
async function holdServices(page: Page): Promise<() => void> {
  let release: () => void = () => undefined;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/services', async (route) => {
    await gate;
    await route.continue().catch(() => undefined);
  });
  return release;
}

const fail500 = (page: Page) =>
  page.route('**/api/services', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'INTERNAL', message: 'Internal Server Error {stack}' }),
    }),
  );

const popularSection = (page: Page) =>
  page.locator('section', { has: page.getByRole('heading', { name: 'Популярні послуги' }) });

async function shotSection(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: 'header { position: static !important; }' });
  await popularSection(page).scrollIntoViewIfNeeded();
  await popularSection(page).screenshot({
    path: screenshotPath(testInfo, 'M1', name),
    animations: 'disabled',
  });
}

test.beforeEach(async ({ resetDb }) => {
  await resetDb();
});

test.describe('F-01 e2e: прайс збігається з сидом, кожна «Записатися» веде на свою послугу', () => {
  test('F-01 AC-M1-01 рядки «назва — ціна — тривалість» = сид зі spec, порядок категорій і послуг', async ({
    page,
  }) => {
    await page.goto('/services');
    await expect(categoryTabs(page).getByRole('link')).toHaveText(CATEGORIES);
    for (const category of CATEGORIES) {
      const expected = SEED.filter((s) => s.category === category);
      const rows = categorySection(page, category).getByRole('listitem');
      await expect(rows).toHaveCount(expected.length);
      for (const [i, s] of expected.entries()) {
        const row = rows.nth(i);
        await expect(row.getByRole('heading', { level: 3 })).toHaveText(s.name);
        expect(nbsp(await row.locator('p.tabular').innerText()), s.name).toBe(s.price);
        expect(nbsp(await row.innerText()), s.name).toContain(`≈ ${s.duration}`);
        // Рядок — не кнопка: у рядку рівно одне посилання.
        await expect(row.getByRole('link')).toHaveCount(1);
        await expect(row.getByRole('button')).toHaveCount(0);
      }
    }
  });

  test('F-01 AC-M1-04 кожна з 20 «Записатися» на /services відкриває /booking?service=<slug> своєї послуги', async ({
    page,
  }, testInfo) => {
    test.setTimeout(120_000);
    const mobile = testInfo.project.name === 'mobile';
    for (const s of SEED) {
      await page.goto('/services');
      const link = categorySection(page, s.category).getByRole('link', {
        name: `Записатися: ${s.name}`,
      });
      await expect(link).toHaveText('Записатися');
      if (mobile) await link.tap();
      else await link.click();
      // Майстер M3 відкривається на «Філія» з уже обраною послугою.
      await expectWizardWith(page, 'branch', [s.slug]);
    }
  });

  test('F-01 AC-M1-05 кожна популярна послуга на головній відкриває свою /booking?service=…, ціна — як у прайсі', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    await page.goto('/');
    const links = page.getByTestId('popular-services').getByRole('link');
    await expect(links.first()).toBeVisible();
    const count = await links.count();
    expect(count).toBeGreaterThanOrEqual(4);
    expect(count).toBeLessThanOrEqual(6);
    const items: { text: string; href: string }[] = [];
    for (let i = 0; i < count; i++) {
      items.push({
        text: nbsp(await links.nth(i).innerText()),
        href: (await links.nth(i).getAttribute('href')) ?? '',
      });
    }
    for (const [i, item] of items.entries()) {
      const s = SEED.find((x) => item.text.includes(x.name));
      expect(s, `популярна послуга «${item.text}» є в сиді`).toBeDefined();
      expect(item.text).toContain(s!.price);
      expect(item.href).toBe(`/booking?service=${s!.slug}`);
      await page.goto('/');
      const link = page.getByTestId('popular-services').getByRole('link').nth(i);
      if (mobile) await link.tap();
      else await link.click();
      await expectWizardWith(page, 'branch', [s!.slug]);
    }
  });

  test('F-01 таби: кожен таб прокручує до свого розділу, активний рівно один', async ({
    page,
  }, testInfo) => {
    const mobile = testInfo.project.name === 'mobile';
    await page.goto('/services');
    for (const name of CATEGORIES) {
      const tab = categoryTabs(page).getByRole('link', { name, exact: true });
      if (mobile) await tab.tap();
      else await tab.click();
      await expect(tab).toHaveAttribute('aria-current', 'true');
      await expect(categoryTabs(page).locator('[aria-current]')).toHaveCount(1);
      await expectSectionAtTop(page, name);
    }
    await expectAccessible(page);
  });
});

test.describe('F-01 AC-M1-02 неактивна послуга', () => {
  const db = () =>
    new pg.Client({
      connectionString:
        process.env.TEST_DATABASE_URL ?? 'postgresql://autohex:autohex@localhost:5432/autohex_test',
    });

  test('F-01 AC-M1-02 isActive=false: послуги немає на /services, у GET /services і в популярних', async ({
    page,
    resetDb,
  }) => {
    const client = db();
    await client.connect();
    try {
      await client.query(
        `UPDATE "Service" SET "isActive" = false WHERE slug = 'wheel-alignment-3d'`,
      );
    } finally {
      await client.end();
    }
    try {
      const api = await page.request.get('/api/services');
      const slugs = (
        (await api.json()) as { categories: { services: { slug: string }[] }[] }
      ).categories.flatMap((c) => c.services.map((s) => s.slug));
      expect(slugs).not.toContain('wheel-alignment-3d');
      expect(slugs).toHaveLength(19);

      await page.goto('/services');
      const suspension = categorySection(page, 'Ходова');
      await expect(suspension.getByRole('listitem')).toHaveCount(1);
      await expect(page.getByText('Розвал-сходження 3D')).toHaveCount(0);

      await page.goto('/');
      await expect(page.getByTestId('popular-services').getByRole('link').first()).toBeVisible();
      await expect(page.getByTestId('popular-services')).not.toContainText('Розвал-сходження');
    } finally {
      await resetDb();
    }
  });
});

test.describe('F-07 e2e: стани /services і головної', () => {
  test('F-07 /services завантаження: скелетон доступний, без горизонтальної прокрутки', async ({
    page,
  }) => {
    const release = await holdServices(page);
    await page.goto('/services');
    await expect(page.getByTestId('services-skeleton')).toBeVisible();
    await expectAccessible(page);
    release();
    await expect(categoryTabs(page)).toBeVisible();
  });

  test('F-07 /services повільна мережа (2 с): скелетон, потім прайс', async ({ page }) => {
    await page.route('**/api/services', async (route) => {
      await new Promise((r) => setTimeout(r, 2_000));
      await route.continue();
    });
    await page.goto('/services');
    await expect(page.getByTestId('services-skeleton')).toBeVisible();
    await expect(categorySection(page, 'Ходова')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('services-skeleton')).toHaveCount(0);
  });

  test('F-07 /services 500: текст людський, компактний; axe, зони, прокрутка', async ({ page }) => {
    await fail500(page);
    await page.goto('/services');
    const alert = page.getByTestId('services-catalog').getByRole('alert');
    await expect(alert).toContainText(apiMessages.loadFailed, { timeout: 15_000 });
    await expectHumanError(alert);
    expect(await page.locator('body').innerHTML()).not.toContain('Internal Server Error');
    await expectAccessible(page);
  });

  test('F-07 /services offline (context.setOffline): «немає з’єднання», повтор офлайн не ламає, онлайн — прайс', async ({
    page,
    context,
  }, testInfo) => {
    const release = await holdServices(page);
    await page.goto('/services');
    await expect(page.getByTestId('services-skeleton')).toBeVisible();
    await context.setOffline(true);
    release();
    const alert = page.getByTestId('services-catalog').getByRole('alert');
    await expect(alert).toContainText(apiMessages.network, { timeout: 15_000 });
    await expectHumanError(alert);
    await expectAccessible(page);
    await saveScreenshot(page, testInfo, 'M1', 'services-offline', { fullPage: false });

    await page.unroute('**/api/services');
    await alert.getByRole('button', { name: 'Спробувати ще раз' }).click();
    await expect(page.getByTestId('services-catalog').getByRole('alert')).toContainText(
      apiMessages.network,
      { timeout: 15_000 },
    );

    // Мережа повернулась — прайс підтягується сам (refetchOnReconnect на подію online, D-090),
    // без натискання «Спробувати ще раз».
    await context.setOffline(false);
    await expect(categorySection(page, 'Ходова')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('services-catalog').getByRole('alert')).toHaveCount(0);
  });

  test('F-07 /services порожньо: axe, зони, прокрутка', async ({ page }) => {
    await page.route('**/api/services', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: '{"categories":[]}' }),
    );
    await page.goto('/services');
    await expect(page.getByTestId('services-catalog')).toContainText('Послуги оновлюються');
    await expectAccessible(page);
  });

  test('F-07 головна: популярні під час завантаження і після 500 — axe, зони, прокрутка, людський текст', async ({
    page,
  }) => {
    const release = await holdServices(page);
    await page.goto('/');
    await expect(page.getByTestId('popular-skeleton')).toBeVisible();
    await expectAccessible(page);
    release();
    await expect(page.getByTestId('popular-services').getByRole('link').first()).toBeVisible();

    await page.unroute('**/api/services');
    await fail500(page);
    await page.goto('/');
    const alert = page.getByTestId('popular-services').getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expectHumanError(alert);
    await expectAccessible(page);
  });

  test('F-07 головна offline (context.setOffline): блок популярних — «немає з’єднання», решта сторінки на місці', async ({
    page,
    context,
  }, testInfo) => {
    const release = await holdServices(page);
    await page.goto('/');
    await expect(page.getByTestId('popular-skeleton')).toBeVisible();
    await context.setOffline(true);
    release();
    const alert = page.getByTestId('popular-services').getByRole('alert');
    await expect(alert).toBeVisible({ timeout: 15_000 });
    await expectHumanError(alert);
    await expect(
      page.getByRole('main').getByRole('link', { name: 'Записатися на ремонт' }).first(),
    ).toBeVisible();
    await shotSection(page, testInfo, 'home-popular-offline');
    await context.setOffline(false);
  });

  test('F-07 успіх: /services і головна — axe, зони, прокрутка; таби після прокрутки (sticky) теж', async ({
    page,
  }) => {
    await page.goto('/services');
    await expect(categorySection(page, 'Кузов і фарбування')).toBeVisible();
    await expectAccessible(page);
    await categoryTabs(page).getByRole('link', { name: 'Шини' }).click();
    await expectSectionAtTop(page, 'Шини');
    await expectAccessible(page);

    await page.goto('/');
    await expect(page.getByTestId('popular-services').getByRole('link').first()).toBeVisible();
    await expectAccessible(page);
  });
});

test.describe('F-08 e2e: навігація на /services', () => {
  test('F-08 мобільне меню на /services: «Послуги і ціни» позначено поточним, зони ≥ 48, axe', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', 'меню-кнопка лише на мобільній ширині');
    await page.goto('/services');
    await expect(categoryTabs(page)).toBeVisible();
    await page.getByRole('button', { name: 'Відкрити меню' }).tap();
    const dialog = page.getByRole('dialog');
    const current = dialog.getByRole('link', { name: 'Послуги і ціни' });
    await expect(current).toHaveAttribute('aria-current', 'page');
    await expect(dialog.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(dialog.getByRole('link', { name: 'Філії' })).not.toHaveAttribute('aria-current');
    // Позначка видима, а не лише атрибут: підкреслення.
    const deco = await current.evaluate((el) => getComputedStyle(el).textDecorationLine);
    expect(deco).toContain('underline');
    await expectAccessible(page);
    await page.evaluate(() => document.fonts.ready);
    await saveScreenshot(page, testInfo, 'M1', 'services-mobile-menu', { fullPage: false });

    // Пункт поточної сторінки закриває меню і лишає на /services.
    await current.tap();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/services$/);
  });

  test('F-08 шапка на /services: «Послуги і ціни» поточний пункт на десктопі', async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'навігація шапки — на ≥1024');
    await page.goto('/services');
    const nav = page.getByRole('navigation', { name: 'Основна навігація' });
    await expect(nav.getByRole('link', { name: 'Послуги і ціни' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
  });
});
