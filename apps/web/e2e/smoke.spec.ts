import { expect, test } from '@playwright/test';

test('головна відкривається українською', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
});
