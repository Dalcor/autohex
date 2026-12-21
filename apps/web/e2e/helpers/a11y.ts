import { expect, type Page } from '@playwright/test';

/** AC-M0-01: немає горизонтальної прокрутки. */
export async function expectNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, 'горизонтальна прокрутка').toBeLessThanOrEqual(0);
}

/**
 * AC-M0-01: кожен видимий інтерактивний елемент має зону натискання ≥ 48×48.
 * Повертає список порушників, щоб тест показав, що саме не так.
 */
export async function findSmallTapTargets(page: Page, min = 48): Promise<string[]> {
  return page.evaluate((minSize) => {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, [role="button"]',
      ),
    );
    // Для radio/checkbox (нативних і Radix [role=checkbox]) зона натискання — уся <label>,
    // що їх обгортає або посилається на них.
    const target = (el: HTMLElement): HTMLElement => {
      const role = el.getAttribute('role');
      const isToggle =
        (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) ||
        role === 'checkbox' ||
        role === 'radio';
      if (isToggle) {
        const label =
          el.closest('label') ??
          (el.id ? document.querySelector<HTMLElement>(`label[for="${el.id}"]`) : null);
        if (label) return label;
      }
      return el;
    };
    return els
      .map(target)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        if (r.width === 0 || r.height === 0 || style.visibility === 'hidden') return false;
        if (el.closest('[aria-hidden="true"]')) return false;
        return r.width < minSize - 0.5 || r.height < minSize - 0.5;
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        const label = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40);
        return `${el.tagName.toLowerCase()} «${label}» ${Math.round(r.width)}×${Math.round(r.height)}`;
      });
  }, min);
}
