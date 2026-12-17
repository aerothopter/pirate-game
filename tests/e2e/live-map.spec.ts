import { expect, test } from '@playwright/test';

// Real GPS path (?gps): the map is downloaded from Overpass where the player stands. Overpass is faked here.
test.use({ geolocation: { latitude: 40, longitude: -75, accuracy: 10 }, permissions: ['geolocation'] });

// A plus-shaped street crossing at the player, ~200 m arms, and a named park on it.
const d = 0.002;
const pts = [[40, -75], [40 + d, -75], [40 - d, -75], [40, -75 + d], [40, -75 - d]];
const overpass = {
  elements: [
    ...pts.map(([lat, lon], i) => ({ type: 'node', id: i + 1, lat, lon })),
    { type: 'way', id: 10, nodes: [2, 1, 3], tags: { highway: 'residential' } },
    { type: 'way', id: 11, nodes: [4, 1, 5], tags: { highway: 'footway' } },
    { type: 'node', id: 20, lat: 40.0005, lon: -75, tags: { leisure: 'park', name: 'Test Park' } },
  ],
};

test('downloads the map where the player is, with Retry after a failure, and caches it', async ({ page }) => {
  // The main server refuses outright (seen as a network error); the mirror is busy once, then answers.
  let calls = 0;
  await page.route('https://overpass-api.de/**', (r) => r.abort('failed'));
  await page.route('https://overpass.private.coffee/**', (r) => (++calls === 1 ? r.fulfill({ status: 504 }) : r.fulfill({ json: overpass })));
  await page.goto('/?gps');
  await expect(page.locator('#map-status')).toContainText('the OSM server is busy');
  await expect(page.locator('#map-status')).toContainText('© OpenStreetMap contributors');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('#map-status')).toHaveCount(0);
  await expect(page.locator('#debug-overlay')).toContainText('map 5 nodes');
  const cached = await page.evaluate(() => JSON.parse(localStorage.getItem('map-v1')!));
  expect(cached.origin).toEqual({ lat: 40, lon: -75 });
  expect(cached.islands.some((i: { name?: string }) => i.name === 'Test Park')).toBe(true);

  await page.reload(); // same place: the cached map, no new download
  await expect(page.locator('#debug-overlay')).toContainText('map 5 nodes');
  expect(calls).toBe(2);
});
