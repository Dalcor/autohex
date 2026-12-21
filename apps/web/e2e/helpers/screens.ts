import type { Page, TestInfo } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Корінь репозиторію (apps/web/e2e/helpers → ../../../..). */
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

/** docs/screenshots/<module>/<name>-<project>.png (project = mobile | desktop). */
export function screenshotPath(testInfo: TestInfo, module: string, name: string): string {
  return path.join(ROOT, 'docs/screenshots', module, `${name}-${testInfo.project.name}.png`);
}

/** Зберігає скріншот сторінки. Саме ці файли перевіряє design-reviewer. */
export async function saveScreenshot(
  page: Page,
  testInfo: TestInfo,
  module: string,
  name: string,
  opts: { fullPage?: boolean } = {},
): Promise<string> {
  const file = screenshotPath(testInfo, module, name);
  // Індикатор помилок next dev («1 Issue») — службовий, у production його немає.
  await page.evaluate(() =>
    document.querySelectorAll('nextjs-portal').forEach((el) => el.remove()),
  );
  await page.screenshot({ path: file, fullPage: opts.fullPage ?? true, animations: 'disabled' });
  return file;
}
