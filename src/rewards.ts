// Treasure, consolation chests and pirate names (design.md 5.2 to 5.4). Pure functions; pass Math.random or a seeded rand.
import type { Tier } from './routing/journey.ts';

export const DIG_RADIUS = 25; // m; digging finds the treasure within this of the spot (the glow shows at the same range)
export const BASE_GOLD: Record<Tier, number> = { short: 1000, medium: 2000, long: 4000 };
export const REPUTATION: Record<Tier, number> = { short: 1, medium: 2, long: 4 };
export const MIN_PROGRESS = 0.2; // giving up with less progress than this pays nothing
export const MIN_MINUTES = 5; // nor does giving up sooner than this after starting

const round10 = (n: number) => Math.round(n / 10) * 10;

/** The full chest: base gold ×0.8 to ×1.2, plus reputation. */
export const chestGold = (tier: Tier, rand: () => number) => round10(BASE_GOLD[tier] * (0.8 + 0.4 * rand()));

/** 1 − (straight-line distance now ÷ at the start), clamped to 0..1. */
export const progress = (startDist: number, nowDist: number) => Math.min(1, Math.max(0, 1 - nowDist / (startDist || 1)));

/** Giving up: a random progress/2 to progress share of a full chest, or nothing under MIN_PROGRESS or MIN_MINUTES. No reputation. */
export const consolationGold = (tier: Tier, p: number, minutes: number, rand: () => number) =>
  p < MIN_PROGRESS || minutes < MIN_MINUTES ? 0 : round10(chestGold(tier, rand) * (p / 2 + (rand() * p) / 2));

const FIRST = ['Red', 'Black', 'Grey', 'Gold', 'Iron', 'Salty', 'Calico', 'One-Eyed', 'Peg-Leg', 'Mad', 'Lucky', 'Stormy', 'Barnacle', 'Captain', 'Old'];
const SECOND = ['beard', 'Anne', 'Jack', 'Mary', 'Bones', 'Finn', 'Kidd', 'Morgan', 'Teach', 'Bonny', 'Flint', 'Silver', 'Nell', 'Pete', 'Rackham'];
const STASH = ['Stash', 'Hoard', 'Plunder', 'Booty', 'Treasure', 'Chest', 'Fortune', 'Loot'];
const pick = <T>(a: T[], rand: () => number) => a[Math.floor(rand() * a.length)];

/** "Redbeard's Stash", "Calico Anne's Hoard". */
export function pirateStash(rand: () => number) {
  const [a, b] = [pick(FIRST, rand), pick(SECOND, rand)];
  return `${b === 'beard' ? `${a}beard` : `${a} ${b}`}'s ${pick(STASH, rand)}`;
}
