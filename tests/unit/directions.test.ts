import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addLandmarks, directionsText, routeLegs } from '../../src/routing/directions.ts';

test('a straight street is one leg', () => {
  const pts = Array.from({ length: 11 }, (_, i) => ({ x: i * 30, y: i * 30 + (i % 2) * 3 })); // ~424 m NE, slight wobble
  const legs = routeLegs(pts);
  assert.equal(legs.length, 1);
  assert.equal(legs[0].dir, 'northeast');
  assert.equal(legs[0].paces, 570); // 424 m / 0.75, rounded to 10
});

test('a curve that bulges past the tolerance splits', () => {
  // Quarter circle, radius 200 m: from (0,0) heading north, bending east.
  const pts = Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20) * (Math.PI / 2);
    return { x: 200 - 200 * Math.cos(a), y: 200 * Math.sin(a) };
  });
  assert.ok(routeLegs(pts, 15).length >= 2);
  assert.equal(routeLegs(pts, 100).length, 1); // bulge is ~59 m, so a loose tolerance keeps one leg
});

test('short jogs merge and same-direction legs join', () => {
  // 200 m north, 10 m east jog, 200 m north again.
  const legs = routeLegs([{ x: 0, y: 0 }, { x: 0, y: 200 }, { x: 10, y: 200 }, { x: 10, y: 400 }]);
  assert.equal(legs.length, 1);
  assert.equal(legs[0].dir, 'north');
});

test('directions text: first, middle templates, last marks the spot', () => {
  const legs = routeLegs([{ x: 0, y: 0 }, { x: 0, y: 300 }, { x: 300, y: 300 }, { x: 300, y: 0 }]);
  assert.deepEqual(directionsText(legs), ['Walk 400 paces north.', 'Then 400 paces east.', 'Bear south for 400 paces, and X marks the spot.']);
});

test('waypoints snap to a nearby intersection', () => {
  // 200 m north then 200 m east, points every 10 m; the corner (index 20) is not an intersection, (0,190) is.
  const pts = [...Array.from({ length: 21 }, (_, i) => ({ x: 0, y: i * 10 })), ...Array.from({ length: 20 }, (_, i) => ({ x: (i + 1) * 10, y: 200 }))];
  const junction = pts.map((_, i) => i === 19);
  assert.equal(routeLegs(pts, 5, junction)[0].to, 19);
  assert.equal(routeLegs(pts, 5, junction, 5)[0].to, 20); // out of snap range: stays at the corner
  assert.equal(routeLegs(pts, 5)[0].to, 20); // no intersection info: no snapping
});

test('landmarks read as "until you see" or "At ..., turn"', () => {
  const legs = routeLegs([{ x: 0, y: 0 }, { x: 0, y: 300 }, { x: 300, y: 300 }, { x: 300, y: 0 }, { x: 0, y: 0 }]);
  legs[0].landmark = ['the jagged rocks', 'the jagged rocks'];
  legs[1].landmark = ['a pod of dolphins', 'the dolphins'];
  assert.deepEqual(directionsText(legs), [
    'Walk 400 paces north, until you see the jagged rocks.',
    'Then 400 paces east.',
    'At the dolphins, turn south for 400 paces.',
    'Head west, 400 paces, and X marks the spot.',
  ]);
});

test('addLandmarks: seeded, never on the treasure leg, no repeats', () => {
  const pts = Array.from({ length: 30 }, (_, i) => ({ x: (i % 2) * 100, y: i * 100 })); // zigzag, many legs
  const a = addLandmarks(routeLegs(pts), 7).map((l) => l.landmark?.[0]);
  assert.deepEqual(addLandmarks(routeLegs(pts), 7).map((l) => l.landmark?.[0]), a);
  assert.equal(a.at(-1), undefined);
  const used = a.filter(Boolean);
  assert.ok(used.length > 0);
  assert.equal(new Set(used).size, used.length);
});

test('16-point compass', () => {
  const leg = (x: number, y: number, n: 8 | 16) => routeLegs([{ x: 0, y: 0 }, { x, y }], 15, undefined, 25, n)[0].dir;
  assert.equal(leg(100, 240, 16), 'north-northeast');
  assert.equal(leg(100, 240, 8), 'northeast');
  assert.equal(leg(-240, -100, 16), 'west-southwest');
  assert.equal(leg(0, -100, 16), 'south');
});
