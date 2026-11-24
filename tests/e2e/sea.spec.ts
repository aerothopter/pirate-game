import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __sea: { ship: { userData: { loaded?: boolean }; rotation: { y: number }; position: { x: number; z: number } }; renderer: { info: { render: { calls: number } } } };
    __mock: { walk(points: { lat: number; lon: number }[]): void; pos: { lat: number; lon: number }; speed: number };
  }
}

test('ship sails where the mock walks and faces its heading', async ({ page }, info) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__sea?.ship.userData.loaded);
  await page.evaluate(() => {
    const { lat, lon } = window.__mock.pos;
    window.__mock.speed = 10;
    window.__mock.walk([{ lat, lon: lon + 0.0003 }]); // ~28 m east
  });
  await expect.poll(() => page.evaluate(() => window.__sea.ship.position.x), { timeout: 30_000 }).toBeGreaterThan(20);
  await expect.poll(() => page.evaluate(() => window.__sea.ship.rotation.y), { timeout: 10_000 }).toBeCloseTo(Math.PI / 2, 2); // turned to face east
  const s = await page.evaluate(() => ({ z: window.__sea.ship.position.z, calls: window.__sea.renderer.info.render.calls }));
  expect(Math.abs(s.z)).toBeLessThan(1);
  expect(s.calls).toBeLessThanOrEqual(20); // mobile draw-call budget
  await info.attach('sea', { body: await page.screenshot(), contentType: 'image/png' });
});
