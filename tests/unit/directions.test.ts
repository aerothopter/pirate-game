import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addLandmarks, currentLeg, directionsText, islandSpots, LANDMARK_OFFSET, LANDMARKS, landmarkSpots, routeLegs } from '../../src/routing/directions.ts';
import { LANDMARK_NAMES } from '../../src/landmarks.ts';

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

test('addLandmarks: sharp turns at intersections only, capped per tier, seeded, no repeats', () => {
  // Square spiral of 100 m legs: every corner turns 90 degrees. Corner 1 also has a gentle 30 degree kink beside it.
  const pts = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }, { x: 100, y: -100 }, { x: -100, y: -100 }, { x: -100, y: 200 }, { x: 200, y: 200 }];
  const all = pts.map(() => true);
  const names = (tier: 'short' | 'medium' | 'long', junction = all, seed = 7) =>
    addLandmarks(routeLegs(pts), pts, junction, tier, seed).map((l) => l.landmark?.[0]);
  assert.equal(names('short').filter(Boolean).length, 2);
  assert.equal(names('medium').filter(Boolean).length, 4);
  const long = names('long');
  assert.equal(long.filter(Boolean).length, 5); // all 5 corners: the cap of 6 is more than there are
  assert.equal(new Set(long.filter(Boolean)).size, 5);
  assert.equal(long.at(-1), undefined); // never at the treasure
  assert.deepEqual(names('long'), long); // seeded
  assert.equal(names('long', pts.map(() => false)).filter(Boolean).length, 0); // no intersections, no landmarks
  // A straight-ish route (turns under 45 degrees) gets none.
  const gentle = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 50, y: 190 }, { x: 50, y: 290 }];
  assert.equal(addLandmarks(routeLegs(gentle), gentle, gentle.map(() => true), 'long', 1).filter((l) => l.landmark).length, 0);
});

test('landmarkSpots: outside the turn, clear of the street; every landmark has a model', () => {
  // North 100 m then east 100 m: the corner at (0,100) turns right, so outside is to the northwest.
  const pts = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }];
  const legs = routeLegs(pts);
  legs[0].landmark = ['a whirlpool', 'the whirlpool'];
  const [spot] = landmarkSpots(legs, pts);
  assert.equal(spot.name, 'the whirlpool');
  assert.ok(spot.x < 0 && spot.y > 100);
  assert.ok(Math.abs(Math.hypot(spot.x, spot.y - 100) - LANDMARK_OFFSET) < 1e-9);
  for (const [, short] of LANDMARKS) assert.ok(LANDMARK_NAMES.includes(short), short);
});

test('currentLeg: the leg nearest the player', () => {
  const pts = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }];
  const legs = routeLegs(pts);
  assert.equal(legs.length, 2);
  assert.equal(currentLeg(legs, pts, { x: 5, y: 20 }), 0);
  assert.equal(currentLeg(legs, pts, { x: 70, y: 95 }), 1);
  assert.equal(currentLeg(legs, pts, { x: 300, y: 300 }), 1); // past the end: still the last leg
});

test('islandSpots: one per stretch of route, clear of every street, seeded', () => {
  const pts = [{ x: 0, y: 0 }, { x: 0, y: 600 }, { x: 600, y: 600 }];
  const r = () => 25;
  const spots = islandSpots(pts, 3, r);
  assert.equal(spots.length, 5); // 1,200 m of route: at 125, 375, 625, 875, 1,125 m
  const legA = (p: { x: number; y: number }) => Math.hypot(p.x, p.y - Math.max(0, Math.min(600, p.y)));
  const legB = (p: { x: number; y: number }) => Math.hypot(p.x - Math.max(0, Math.min(600, p.x)), p.y - 600);
  for (const s of spots) assert.ok(Math.min(legA(s), legB(s)) >= 25 + 15 - 1e-9, JSON.stringify(s));
  assert.deepEqual(islandSpots(pts, 3, r), spots);
  for (const n of islandSpots(pts, 3, r, spots)) assert.ok(spots.every((q) => Math.hypot(q.x - n.x, q.y - n.y) >= 65)); // kept off avoided spots
});
