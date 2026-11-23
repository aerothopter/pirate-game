import { expect, test } from '@playwright/test';

test('route preview draws a journey', async ({ page }) => {
  await page.goto('/preview.html');
  await page.getByText('Long').click();
  await expect(page.locator('#info')).toContainText(/^long: \d+ m/);
  await expect(page.locator('polyline')).toHaveCount(1);
});
