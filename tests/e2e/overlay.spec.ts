import { expect, test } from '@playwright/test';

test('overlay shows mock coordinates and teleports', async ({ page }) => {
  await page.goto('/');
  const overlay = page.locator('#debug-overlay');
  await expect(overlay).toContainText('32.767800, -117.093000');
  await expect(overlay).toContainText(/map \d+ nodes, \d+ islands/);
  await overlay.getByText('N100').click();
  await expect(overlay).toContainText('32.768699'); // 100 m north
});

test('a thrown error appears in the log', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => setTimeout(() => { throw new Error('kaboom'); }));
  await page.evaluate(() => { void Promise.reject(new Error('rejected kaboom')); });
  const errors = page.locator('#debug-overlay').getByText(/Errors: \d/);
  await expect(errors).toHaveText('Errors: 2');
  await errors.click();
  await expect(page.locator('#error-log')).toContainText('kaboom');
  await expect(page.locator('#error-log')).toContainText('rejected kaboom');
});

test('debug stats minimize and show, remembered across a restart', async ({ page }) => {
  await page.goto('/');
  const overlay = page.locator('#debug-overlay');
  await expect(overlay.getByText('N100')).toBeVisible();
  await overlay.getByRole('button', { name: 'Show or hide debug stats' }).click();
  await expect(overlay.getByText('N100')).toBeHidden();
  await page.reload();
  await expect(overlay.getByRole('button', { name: 'Show or hide debug stats' })).toHaveText('Debug ▴');
  await expect(overlay.getByText('N100')).toBeHidden();
  await overlay.getByRole('button', { name: 'Show or hide debug stats' }).click();
  await expect(overlay.getByText('N100')).toBeVisible();
});
