import { expect, test, type Page } from '@playwright/test';

interface Pt { x: number; y: number }
declare global {
  interface Window {
    __journey: { active?: { journey: { tier: string; seed: number }; startedAt?: number }; route?: { pts: Pt[]; legs: { from: number; to: number }[] } };
  }
}

// Map meters to lat/lon around the baked origin (same flat projection as src/location/geo.ts).
export const teleport = (page: Page, p: Pt) =>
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

  // On the last leg, 15 m short of the X: that leg is current, the treasure is within the 25 m dig radius.
  const last = route.legs.at(-1)!;
  const [a, b] = [route.pts[last.from], route.pts[last.to]];
  const k = Math.min(1, 15 / Math.hypot(b.x - a.x, b.y - a.y));
  await teleport(page, { x: b.x + (a.x - b.x) * k, y: b.y + (a.y - b.y) * k });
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

test('dig: sand with no journey, a chest at the X, gold and reputation saved', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Dig' }).click();
  await expect(page.locator('#toast')).toHaveText('Nothing here but sand, matey.');
  await page.getByRole('button', { name: /^Medium/ }).click();
  const route = await page.evaluate(() => window.__journey.route!);
  await page.getByRole('button', { name: 'Dig' }).click(); // at the start: too far
  await expect(page.locator('#toast')).toHaveText('Nothing here but sand, matey.');
  const x = route.pts.at(-1)!;
  await teleport(page, { x: x.x + 12, y: x.y + 16 }); // 20 m off: inside the 25 m dig radius
  await page.getByRole('button', { name: 'Dig' }).click();
  await expect(page.locator('#chest')).toContainText(/You dug up [\d,]+ gold from .+'s \w+! \+2 reputation\./);
  const gold = Number((await page.locator('#purse').textContent())!.match(/^([\d,]+) gold/)![1].replace(/,/g, ''));
  expect(gold).toBeGreaterThanOrEqual(1600);
  expect(gold).toBeLessThanOrEqual(2400);
  await expect(page.locator('#purse')).toContainText('2 reputation');
  await info.attach('chest', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Aye!' }).click();
  await page.reload();
  await expect(page.locator('#purse')).toHaveText(`${gold.toLocaleString('en-US')} gold · 2 reputation`);
});

test('give up pays a consolation chest by progress, no reputation', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Long/ }).click();
  const route = await page.evaluate(() => window.__journey.route!);
  const x = route.pts.at(-1)!;
  await teleport(page, { x: x.x * 0.6, y: x.y * 0.6 }); // straight-line 40% closer than the start (origin)
  await page.evaluate(() => (window.__journey.active!.startedAt = Date.now() - 6 * 60000)); // walked 6 minutes
  await page.getByRole('button', { name: 'Give up' }).click();
  await expect(page.locator('#toast')).toContainText('Tap Give up again');
  await page.getByRole('button', { name: 'Give up' }).click();
  await expect(page.locator('#chest')).toContainText(/small chest .*: [\d,]+ gold\. \(\d+% of the way there\.\)/);
  await expect(page.locator('#purse')).toContainText('0 reputation');
});

test('giving up right away pays nothing', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /^Short/ }).click();
  await page.getByRole('button', { name: 'Give up' }).click();
  await page.getByRole('button', { name: 'Give up' }).click();
  await expect(page.locator('#chest')).toContainText('nothing down there but sand');
  await expect(page.locator('#purse')).toHaveText('0 gold · 0 reputation');
});

test('set home, then go home charts a route back with the treasure at home', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Set home' }).click();
  await expect(page.getByRole('button', { name: 'Go home' })).toBeVisible();
  await page.getByRole('button', { name: 'Go home' }).click();
  await expect(page.locator('#toast')).toContainText('already home');
  // Walk somewhere: borrow a short journey's treasure spot, then drop that journey.
  await page.getByRole('button', { name: /^Short/ }).click();
  const away = await page.evaluate(() => window.__journey.route!.pts.at(-1)!);
  await page.getByRole('button', { name: 'Give up' }).click();
  await page.getByRole('button', { name: 'Give up' }).click();
  await page.getByRole('button', { name: 'Aye!' }).click();
  await page.reload(); // home survives a restart
  await expect(page.getByRole('button', { name: 'Go home' })).toBeVisible();
  await teleport(page, away); // after the reload: the mock starts at its default spot again
  await page.getByRole('button', { name: 'Go home' }).click();
  await expect(page.locator('#directions li').last()).toContainText('X marks the spot');
  const x = await page.evaluate(() => window.__journey.route!.pts.at(-1)!);
  expect(Math.hypot(x.x, x.y)).toBeLessThan(50); // treasure at home (the mock's start)
  await page.getByRole('button', { name: 'Ship' , exact: true }).click();
  await page.getByRole('button', { name: 'Give up' }).click();
  await page.getByRole('button', { name: 'Give up' }).click();
  await page.getByRole('button', { name: 'Aye!' }).click();
  await expect(page.getByRole('button', { name: 'Set home' })).toBeVisible(); // used up
});
