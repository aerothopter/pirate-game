import { expect, test } from '@playwright/test';

test('route preview draws a journey', async ({ page }) => {
  await page.goto('/preview.html');
  await page.getByText('Long').click();
  await expect(page.locator('#info')).toContainText(/^long: \d+ m/);
  await expect(page.locator('polyline')).toHaveCount(1);
  await expect(page.locator('#dirs li').first()).toContainText(/^Walk \d+ paces \w+/);
  await expect(page.locator('#dirs li').last()).toContainText('X marks the spot.');
  const legs = await page.locator('#dirs li').count();
  await page.locator('#tol').fill('60');
  expect(await page.locator('#dirs li').count()).toBeLessThanOrEqual(legs);
});
