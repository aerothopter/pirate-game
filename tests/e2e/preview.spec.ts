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

test('preview shows the live ship from the game tab', async ({ page, context }) => {
  await page.goto('/preview.html');
  const game = await context.newPage();
  await game.goto('/');
  await game.evaluate(() => (window as unknown as { __mock: { setPosition(p: { lat: number; lon: number }): void } }).__mock.setPosition({ lat: 32.7678, lon: -117.093 + 0.001 })); // ~94 m east
  await expect.poll(async () => Number(await page.locator('circle[fill="#e67e22"]').getAttribute('cx'))).toBeGreaterThan(80);
});
