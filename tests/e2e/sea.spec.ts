import { expect, test } from '@playwright/test';

declare global {
  interface Window {
    __sea: { setJourney(j: unknown): void; scene: { getObjectByName(n: string): { visible: boolean } | undefined }; ship: { userData: { loaded?: boolean }; rotation: { y: number }; position: { x: number; z: number } }; renderer: { info: { render: { calls: number } } } };
    __mock: { setPosition(p: { lat: number; lon: number }): void; walk(points: { lat: number; lon: number }[]): void; pos: { lat: number; lon: number }; speed: number };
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

test('islands show near the ship, the ship docks at their edge, landmarks and treasure glow show', async ({ page }, info) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__sea?.ship.userData.loaded);
  // A journey island 41 m west, 69 m south of the origin (fill islands come with journeys); stand on its centre.
  await page.evaluate(() => window.__sea.setJourney({ landmarks: [], islands: [{ name: '-1_-1', x: -41, y: -69, seed: 123, kind: 'fill' }], treasure: { x: 900, y: 900 } }));
  await page.evaluate(() => window.__mock.setPosition({ lat: 32.7678 - 69 / 111320, lon: -117.093 - 41 / 93620 }));
  await expect.poll(() => page.evaluate(() => window.__sea.scene.getObjectByName('island -1_-1')?.visible)).toBe(true);
  const docked = await page.evaluate(() => Math.hypot(window.__sea.ship.position.x + 41, window.__sea.ship.position.z - 69));
  expect(docked).toBeGreaterThan(20); // at the edge, not in the middle
  expect(await page.evaluate(() => window.__sea.scene.getObjectByName('island El Cerrito'))).toBeUndefined(); // 2.6 km away: not built
  await page.evaluate(() => window.__sea.setJourney({ landmarks: [{ name: 'the whirlpool', x: -10, y: -40 }], treasure: { x: -31, y: -69 } })); // 10 m from the player
  await expect.poll(() => page.evaluate(() => window.__sea.scene.getObjectByName('the whirlpool')?.visible)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__sea.scene.getObjectByName('treasure glow')?.visible)).toBe(true); // within the 25 m dig radius
  await page.evaluate(() => window.__sea.setJourney({ landmarks: [], treasure: { x: 500, y: 500 } }));
  await expect.poll(() => page.evaluate(() => window.__sea.scene.getObjectByName('treasure glow')?.visible)).toBe(false); // far away
  await info.attach('island', { body: await page.screenshot(), contentType: 'image/png' });
});
