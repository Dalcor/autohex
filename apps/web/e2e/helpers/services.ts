import type { ServicesResponse } from '@autohex/contracts';
import { expect, type Locator, type Page } from '@playwright/test';

/** Ціна в прайсі: «1 200 ₴», «від 450 ₴» або «безкоштовно» (AC-M1-01; пробіли — нерозривні). */
export const PRICE_FORMAT = /^(від )?\d{1,3}( \d{3})* ₴$|^безкоштовно$/;

/** Каталог з API через rewrite сайту — еталон для порівняння зі сторінкою. */
export async function fetchCatalog(page: Page): Promise<ServicesResponse> {
  const res = await page.request.get('/api/services');
  expect(res.ok()).toBeTruthy();
  return (await res.json()) as ServicesResponse;
}

/** Таби категорій на /services. */
export const categoryTabs = (page: Page): Locator =>
  page.getByRole('navigation', { name: 'Категорії послуг' });

/** Розділ категорії за назвою (section з aria-labelledby на заголовок). */
export const categorySection = (page: Page, name: string): Locator =>
  page.getByRole('region', { name, exact: true });

/**
 * Чекає, поки плавна прокрутка завершиться і заголовок розділу стане під липкими табами:
 * видно повністю і не перекритий ні шапкою, ні табами.
 */
export async function expectSectionAtTop(page: Page, name: string): Promise<void> {
  const heading = categorySection(page, name).getByRole('heading', { level: 2 });
  // Відстань від низу табів до заголовка: 0…63 px — розділ прокручено до верху і він не під табами.
  await expect
    .poll(
      async () => {
        const tabs = await categoryTabs(page).boundingBox();
        const h = await heading.boundingBox();
        if (!tabs || !h) return 'немає табів або заголовка';
        const gap = Math.round(h.y - (tabs.y + tabs.height));
        return gap >= 0 && gap < 64 ? 'під табами' : `відстань ${gap} px`;
      },
      { message: `заголовок «${name}» одразу під липкими табами`, timeout: 5_000 },
    )
    .toBe('під табами');
}
