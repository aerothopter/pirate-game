import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chestGold, consolationGold, pirateStash, progress, PROGRESS_FLOOR } from '../../src/rewards.ts';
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

test('progress: design example, clamped, floored', () => {
  assert.ok(Math.abs(progress(1000, 300) - 0.7) < 1e-9);
  assert.equal(progress(1000, 0), 1);
  assert.equal(progress(1000, 1500), PROGRESS_FLOOR); // walked away
  assert.equal(progress(0, 10), PROGRESS_FLOOR); // no division by zero
});

test('consolation gold: progress/2 to progress of a full chest', () => {
  const rand = mulberry32(2);
  for (let i = 0; i < 200; i++) {
    const g = consolationGold('short', 0.7, rand);
    assert.ok(g >= 800 * 0.35 - 10 && g <= 1200 * 0.7 + 10, String(g));
  }
});

test('pirate stash names', () => {
  assert.equal(pirateStash(() => 0), "Redbeard's Stash");
  const rand = mulberry32(3);
  for (let i = 0; i < 50; i++) assert.match(pirateStash(rand), /^[A-Z][\w -]+'s [A-Z]\w+$/);
});
