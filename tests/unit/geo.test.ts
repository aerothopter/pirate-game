import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, toLatLon, toMeters } from '../../src/location/geo.ts';
import { DEFAULT_MOCK_POSITION as origin, MockSource } from '../../src/location/mock-source.ts';

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('distance: one degree of latitude is about 111.2 km', () => {
  near(distance({ lat: 0, lon: 0 }, { lat: 1, lon: 0 }), 111195, 1);
});

test('distance: known pair (San Diego to Los Angeles, ~179 km)', () => {
  near(distance({ lat: 32.7157, lon: -117.1611 }, { lat: 34.0522, lon: -118.2437 }), 179400, 1000);
});

test('toMeters: axes point east and north', () => {
  const m = toMeters(origin, { lat: origin.lat + 0.001, lon: origin.lon + 0.001 });
  near(m.y, 111.2, 0.1);
  near(m.x, 111.2 * Math.cos(origin.lat * Math.PI / 180), 0.1);
});

test('toMeters agrees with haversine within 1 m at 3 km', () => {
  for (const [x, y] of [[3000, 0], [0, -3000], [2121, 2121], [-2121, -2121]]) {
    const p = toLatLon(origin, { x, y });
    near(distance(origin, p), Math.hypot(x, y), 1);
  }
});

test('toLatLon inverts toMeters', () => {
  const p = { lat: 32.78, lon: -117.11 };
  const back = toLatLon(origin, toMeters(origin, p));
  near(back.lat, p.lat, 1e-9);
  near(back.lon, p.lon, 1e-9);
});

test('mock: held key moves at speed, scripted path ends on its last point', () => {
  const mock = new MockSource();
  mock.speed = 2;
  mock.dir = { x: 0, y: 1 };
  mock.tick(5);
  near(toMeters(origin, mock.pos).y, 10, 0.01);

  const a = toLatLon(origin, { x: 10, y: 10 }), b = toLatLon(origin, { x: 10, y: 30 });
  mock.walk([a, b]);
  mock.tick(5); // 10 m: reaches a
  near(distance(mock.pos, a), 0, 0.01);
  mock.tick(100); // well past b: stops there, then keys take over again
  near(distance(mock.pos, b), 0, 0.01);
});
