import type { Island } from '../map/map.ts';
import { astar, dist, nearestNode, pathLength, type Graph } from './graph.ts';

// Routing constants (prototype-plan.md "Route").
export const TIERS = { short: 5, medium: 10, long: 15 } as const; // minutes
export type Tier = keyof typeof TIERS;
const WALK_SPEED = 1.3; // m/s
const BAND = 0.15; // accepted length ± fraction
const SNAP = 50; // m, max player-to-graph distance
const T_MIN = 0.35, T_MAX = 0.7; // treasure straight-line distance, × L
const WAYPOINT_RADIUS = 0.4; // × L around the start-treasure midpoint
const WAYPOINTS: Record<Tier, number> = { short: 1, medium: 2, long: 3 };
const MAX_REPEAT = 0.2; // max fraction of the route walked twice
const WAYPOINT_TRIES = 50;
const TREASURE_TRIES = 30;
const FALLBACK_TRIES = 100;

export interface Journey {
  seed: number;
  tier: Tier;
  start: number;
  /** Graph node of the treasure. */
  spot: number;
  islandId?: string;
  path: number[];
  length: number;
}

export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fraction of the route's length that walks an edge already walked. */
export function repeatFraction(g: Graph, path: number[]) {
  const seen = new Set<string>();
  let rep = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    if (seen.has(key)) rep += dist(g, a, b);
    seen.add(key);
  }
  return rep / (pathLength(g, path) || 1);
}

/**
 * Wandering route from the player's position (meters) to a treasure spot.
 * Returns 'uncharted' when the player is over 50 m from any street, null if nothing fits.
 */
export function planJourney(
  g: Graph,
  islands: Island[],
  player: { x: number; y: number },
  tier: Tier,
  seed: number,
  lastSpot?: number,
): Journey | 'uncharted' | null {
  const snap = nearestNode(g, player.x, player.y);
  if (snap.d > SNAP) return 'uncharted';
  const S = snap.node;
  const L = TIERS[tier] * 60 * WALK_SPEED;
  const inBand = (len: number) => Math.abs(len - L) <= BAND * L;
  const rand = mulberry32(seed);
  const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];

  const inRing = (n: number) => {
    const d = dist(g, S, n);
    return n !== lastSpot && d >= T_MIN * L && d <= T_MAX * L;
  };
  const islandSpots = islands.filter((i) => inRing(i.spotNode));
  const plain: number[] = [];
  const islandNodes = new Set(islands.map((i) => i.spotNode));
  for (let n = 0; n < g.x.length; n++) if (inRing(n) && !islandNodes.has(n)) plain.push(n);
  if (!islandSpots.length && !plain.length) return null;

  const make = (spot: number, island: Island | undefined, path: number[]): Journey => ({
    seed, tier, start: S, spot, islandId: island?.id, path, length: pathLength(g, path),
  });

  const chooseT = () => {
    const island = islandSpots.length && (!plain.length || rand() < 0.5) ? pick(islandSpots) : undefined;
    return { spot: island?.spotNode ?? pick(plain), island };
  };

  for (let t = 0; t < TREASURE_TRIES; t++) {
    const { spot, island } = chooseT();
    const mx = (g.x[S] + g.x[spot]) / 2, my = (g.y[S] + g.y[spot]) / 2;
    const near: number[] = [];
    for (let n = 0; n < g.x.length; n++) if (Math.hypot(g.x[n] - mx, g.y[n] - my) <= WAYPOINT_RADIUS * L) near.push(n);
    for (let w = 0; w < WAYPOINT_TRIES; w++) {
      const stops = [S, ...Array.from({ length: WAYPOINTS[tier] }, () => pick(near)), spot];
      const path = [S];
      let ok = true;
      for (let i = 1; i < stops.length && ok; i++) {
        const seg = astar(g, stops[i - 1], stops[i]);
        if (seg) path.push(...seg.slice(1));
        else ok = false;
        if (ok && pathLength(g, path) > (1 + BAND) * L) ok = false; // already too long
      }
      if (ok && inBand(pathLength(g, path)) && repeatFraction(g, path) <= MAX_REPEAT) return make(spot, island, path);
    }
  }

  // Last resort: the plain shortest path to a treasure whose path length is in band.
  for (let t = 0; t < FALLBACK_TRIES; t++) {
    const { spot, island } = chooseT();
    const path = astar(g, S, spot);
    if (path && inBand(pathLength(g, path))) return make(spot, island, path);
  }
  return null;
}
