import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { HomeMap } from '../../src/map/map.ts';
import { astar, buildGraph, pathLength } from '../../src/routing/graph.ts';
import { passesTreasureEarly, planJourney, repeatFraction, TIERS, type Journey, type Tier } from '../../src/routing/journey.ts';

// 31×31 street grid, 20 m blocks, origin at the centre.
const nodes: [number, number][] = [];
const edges: [number, number][] = [];
const N = 31;
for (let j = 0; j < N; j++)
  for (let i = 0; i < N; i++) {
    nodes.push([(i - 15) * 20, (j - 15) * 20]);
    const n = j * N + i;
    if (i) edges.push([n - 1, n]);
    if (j) edges.push([n - N, n]);
  }
const grid = buildGraph({ nodes, edges });

test('A* on a grid finds the Manhattan distance', () => {
  const path = astar(grid, 0, N * N - 1)!;
  assert.equal(path[0], 0);
  assert.equal(path.at(-1), N * N - 1);
  assert.equal(pathLength(grid, path), 2 * 30 * 20);
});

test('A* returns null when unreachable', () => {
  const g = buildGraph({ nodes: [[0, 0], [10, 0], [50, 0]], edges: [[0, 1]] });
  assert.equal(astar(g, 0, 2), null);
});

test('repeatFraction counts walking a street twice', () => {
  const g = buildGraph({ nodes: [[0, 0], [10, 0], [20, 0]], edges: [[0, 1], [1, 2]] });
  assert.equal(repeatFraction(g, [0, 1, 2]), 0);
  assert.equal(repeatFraction(g, [0, 1, 2, 1]), 1 / 3);
});

test('passesTreasureEarly: only the final approach may come within 50 m', () => {
  // Treasure at node 3 (x=200). Straight approach is fine; a detour past it first is not.
  const g = buildGraph({ nodes: [[0, 0], [100, 0], [180, 0], [200, 0], [230, 100], [400, 0]], edges: [] });
  assert.equal(passesTreasureEarly(g, [0, 1, 2, 3]), false);
  assert.equal(passesTreasureEarly(g, [0, 2, 5, 4, 3]), true); // node 2 is 20 m away, then leaves
  assert.equal(passesTreasureEarly(g, [0, 5, 3]), true); // segment 0-5 runs straight over it
  assert.equal(passesTreasureEarly(g, [4, 3]), false);
});

const inBand = (j: Journey, tier: Tier) => {
  const L = TIERS[tier] * 60 * 1.3;
  assert.ok(Math.abs(j.length - L) <= 0.15 * L, `${tier} length ${j.length.toFixed(0)} vs ${L}`);
};

test('grid: journeys land in the length band and repeat little', () => {
  for (const tier of ['short', 'medium', 'long'] as Tier[])
    for (let seed = 1; seed <= 5; seed++) {
      const j = planJourney(grid, [], { x: 0, y: 0 }, tier, seed);
      assert.ok(j && typeof j === 'object', `${tier} seed ${seed}`);
      inBand(j, tier);
      assert.ok(repeatFraction(grid, j.path) <= 0.2);
      assert.ok(!passesTreasureEarly(grid, j.path));
      assert.equal(j.path[0], j.start);
      assert.equal(j.path.at(-1), j.spot);
    }
});

test('far from any street is uncharted', () => {
  assert.equal(planJourney(grid, [], { x: 1000, y: 1000 }, 'short', 1), 'uncharted');
});

const map: HomeMap = JSON.parse(readFileSync(new URL('../../public/map/home.json', import.meta.url), 'utf8'));
const home = buildGraph(map);

test('baked map: journeys from home land in band, deterministic per seed, avoid the last spot', () => {
  for (const tier of ['short', 'medium', 'long'] as Tier[])
    for (let seed = 1; seed <= 10; seed++) {
      const j = planJourney(home, map.islands, { x: 0, y: 0 }, tier, seed) as Journey;
      assert.ok(j && typeof j === 'object', `${tier} seed ${seed}`);
      inBand(j, tier);
      assert.ok(!passesTreasureEarly(home, j.path), `${tier} seed ${seed} passes the treasure early`);
      assert.deepEqual(planJourney(home, map.islands, { x: 0, y: 0 }, tier, seed), j);
      const again = planJourney(home, map.islands, { x: 0, y: 0 }, tier, seed, j.spot) as Journey;
      assert.notEqual(again.spot, j.spot);
    }
});
