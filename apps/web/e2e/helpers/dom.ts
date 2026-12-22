import type { Locator } from '@playwright/test';

/**
 * Технічні сліди в тексті, які клієнт ніколи не має бачити (AC-M0-03, скіл ui-states):
 * англійське Error, HTTP-коди 4xx/5xx, stack, фігурні дужки JSON.
 */
export const TECH_LEAK = /Error|\b[45]\d\d\b|stack|[{}]/;

/**
 * Те саме без HTTP-кодів — для всієї сторінки, де трицифрові числа законні
 * (ціни «від 450 ₴», лічильник «0 / 500»).
 */
export const TECH_WORDS = /Error|stack|[{}]/;

export async function visibleText(locator: Locator): Promise<string> {
  return locator.evaluate((el) => (el as HTMLElement).innerText);
}
