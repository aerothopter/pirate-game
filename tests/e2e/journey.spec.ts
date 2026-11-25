import { expect, test, type Page } from '@playwright/test';

interface Pt { x: number; y: number }
declare global {
  interface Window {
    __journey: { active?: { journey: { tier: string; seed: number } }; route?: { pts: Pt[]; legs: { from: number; to: number }[] } };
  }
}

// Map meters to lat/lon around the baked origin (same flat projection as src/location/geo.ts).
const teleport = (page: Page, p: Pt) =>
  page.evaluate(({ x, y }) => {
    const m = window as unknown as { __mock: { setPosition(p: { lat: number; lon: number }): void } };
    m.__mock.setPosition({ lat: 32.7678 + y / 111320, lon: -117.093 + x / (111320 * Math.cos((32.7678 * Math.PI) / 180)) });
  }, p);

test('start a journey, follow it, the treasure glows, and it survives a restart', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Short/ }).click();
  await expect(page.locator('#directions li').first()).toContainText(/^Walk \d+ paces/);
  await expect(page.locator('#directions li.current')).toHaveCount(1);
  await info.attach('map view', { body: await page.screenshot(), contentType: 'image/png' });
  const route = await page.evaluate(() => window.__journey.route!);
  const seed = await page.evaluate(() => window.__journey.active!.journey.seed);

  // Midway along the last leg: that leg is current, the treasure is within 50 m.
  const last = route.legs.at(-1)!;
  const [a, b] = [route.pts[last.from], route.pts[last.to]];
  await teleport(page, { x: (a.x * 0.2 + b.x * 0.8), y: (a.y * 0.2 + b.y * 0.8) });
  await expect(page.locator('#directions li.current')).toHaveText(/X marks the spot/);
  await page.getByRole('button', { name: 'Ship' }).click();
  await expect(page.locator('#map-view')).toBeHidden();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sea: { scene: { getObjectByName(n: string): { visible: boolean } } } }).__sea.scene.getObjectByName('treasure glow').visible)).toBe(true);
  await expect(page.locator('#toast')).toContainText('glows');
  await info.attach('glow', { body: await page.screenshot(), contentType: 'image/png' });

  // Restart: the same journey comes back.
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__journey?.active?.journey.seed)).toBe(seed);
  await page.getByRole('button', { name: 'Give up' }).click();
  await expect(page.getByRole('button', { name: /^Long/ })).toBeVisible();
});

test('a journey saved on an older map bake is dropped', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Short/ }).click();
  await page.evaluate(() => {
    const key = 'CapacitorStorage.journey'; // where @capacitor/preferences keeps it on the web
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), mapNodes: 1 }));
  });
  await page.reload();
  await expect(page.getByRole('button', { name: /^Short/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('CapacitorStorage.journey'))).toBeNull();
});

test('weak and lost signal flags', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /^Short/ })).toBeVisible();
  const accuracy = (a: number) => page.evaluate((a) => {
    const m = (window as unknown as { __mock: { accuracy: number; setPosition(p: { lat: number; lon: number }): void; pos: { lat: number; lon: number } } }).__mock;
    m.accuracy = a;
    m.setPosition(m.pos);
  }, a);
  await accuracy(40);
  await expect(page.locator('#signal')).toContainText('Weak signal');
  await accuracy(80);
  await expect(page.locator('#signal')).toContainText('paused');
  await page.getByRole('button', { name: /^Short/ }).click();
  await expect(page.locator('#toast')).toContainText('too weak');
  await accuracy(5);
  await expect(page.locator('#signal')).toBeHidden();
});
