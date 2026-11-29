import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chestGold, consolationGold, pirateStash, progress } from '../../src/rewards.ts';
import { mulberry32 } from '../../src/routing/journey.ts';

test('chest gold stays within ×0.8 to ×1.2 of base, in tens', () => {
  const rand = mulberry32(1);
  for (let i = 0; i < 200; i++) {
    const g = chestGold('medium', rand);
    assert.ok(g >= 1600 && g <= 2400 && g % 10 === 0, String(g));
  }
  assert.equal(chestGold('long', () => 0), 3200);
  assert.equal(chestGold('short', () => 0.999999), 1200);
});

test('progress: design example, clamped', () => {
  assert.ok(Math.abs(progress(1000, 300) - 0.7) < 1e-9);
  assert.equal(progress(1000, 0), 1);
  assert.equal(progress(1000, 1500), 0); // walked away
  assert.equal(progress(0, 10), 0); // no division by zero
});

test('consolation gold: progress/2 to progress of a full chest', () => {
  const rand = mulberry32(2);
  for (let i = 0; i < 200; i++) {
    const g = consolationGold('short', 0.7, 10, rand);
    assert.ok(g >= 800 * 0.35 - 10 && g <= 1200 * 0.7 + 10, String(g));
  }
});

test('consolation gold: nothing under 20% of the way or 5 minutes', () => {
  assert.equal(consolationGold('long', 0.19, 30, Math.random), 0);
  assert.equal(consolationGold('long', 0.9, 4.9, Math.random), 0);
  assert.ok(consolationGold('long', 0.2, 5, Math.random) > 0);
});

test('pirate stash names', () => {
  assert.equal(pirateStash(() => 0), "Redbeard's Stash");
  const rand = mulberry32(3);
  for (let i = 0; i < 50; i++) assert.match(pirateStash(rand), /^[A-Z][\w -]+'s [A-Z]\w+$/);
});
