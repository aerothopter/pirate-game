import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { HomeMap } from '../../src/map/map.ts';

const map: HomeMap = JSON.parse(readFileSync(new URL('../../public/map/home.json', import.meta.url), 'utf8'));
const adj = map.nodes.map(() => [] as number[]);
for (const [a, b] of map.edges) adj[a].push(b), adj[b].push(a);

test('every island treasure spot is a node on the graph', () => {
  assert.ok(map.islands.length > 0);
  for (const i of map.islands) assert.ok(adj[i.spotNode]?.length > 0, `island ${i.id} spot ${i.spotNode}`);
});

test('the graph is one connected piece', () => {
  const seen = new Set([0]);
  const stack = [0];
  while (stack.length) for (const m of adj[stack.pop()!]) if (!seen.has(m)) seen.add(m), stack.push(m);
  assert.equal(seen.size, map.nodes.length);
});

test('islands are at least 150 m apart', () => {
  for (const a of map.islands) for (const b of map.islands) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 150, `${a.id} ${b.id}`);
});
