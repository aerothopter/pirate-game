import type { Island } from '../map/map.ts';
import { astar, dist, nearestNode, pathLength, type Graph } from './graph.ts';

// Routing constants (prototype-plan.md "Route").
export const TIERS = { short: 10, medium: 20, long: 30 } as const; // minutes
export type Tier = keyof typeof TIERS;
const WALK_SPEED = 1.0; // m/s; effective pace while playing: 1.3 m/s walking, slowed by stops to check the phone
const BAND = 0.15; // accepted length ± fraction
const SNAP = 50; // m, max player-to-graph distance
const T_MIN = 0.35, T_MAX = 0.7; // treasure straight-line distance, × L
const WAYPOINT_RADIUS = 0.4; // × L around the start-treasure midpoint
const WAYPOINTS: Record<Tier, number> = { short: 1, medium: 2, long: 3 };
export const MAX_REUSE = 100; // m; longest stretch of street the route may walk a second time, and only after looping away
export const TREASURE_CLEARANCE = 50; // m; the route may come this close to the treasure only on its final approach
const WAYPOINT_TRIES = 50;
const TREASURE_TRIES = 80;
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

/**
 * True if the route turns back on itself: an immediate U-turn anywhere, or re-walking
 * a stretch of street of MAX_REUSE or more. Crossing itself at an intersection is fine.
 */
export function doublesBack(g: Graph, path: number[], maxReuse = MAX_REUSE) {
  const seen = new Set<string>();
  let run = 0; // length of the current stretch of already-walked edges
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (i > 1 && b === path[i - 2]) return true;
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    run = seen.has(key) ? run + dist(g, a, b) : 0;
    if (run >= maxReuse) return true;
    seen.add(key);
  }
  return false;
}

/** Distance from point p to segment a-b (graph nodes). */
function segDist(g: Graph, p: number, a: number, b: number) {
  const dx = g.x[b] - g.x[a], dy = g.y[b] - g.y[a];
  const t = Math.max(0, Math.min(1, ((g.x[p] - g.x[a]) * dx + (g.y[p] - g.y[a]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(g.x[a] + t * dx - g.x[p], g.y[a] + t * dy - g.y[p]);
}

/**
 * True if the route passes within TREASURE_CLEARANCE of its end before the final approach,
 * i.e. once it first comes that close it must stay that close to the end (no shortcut past the treasure).
 */
export function passesTreasureEarly(g: Graph, path: number[], clearance = TREASURE_CLEARANCE) {
  const spot = path[path.length - 1];
  let k = 1;
  while (k < path.length && segDist(g, spot, path[k - 1], path[k]) > clearance) k++;
  for (let i = k; i < path.length; i++) if (dist(g, path[i], spot) > clearance) return true;
  return false;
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
    for (let n = 0; n < g.x.length; n++) if (g.adj[n].length >= 6 && Math.hypot(g.x[n] - mx, g.y[n] - my) <= WAYPOINT_RADIUS * L) near.push(n); // intersections only (3+ streets), so there's a fresh way onward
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
      if (ok && inBand(pathLength(g, path)) && !doublesBack(g, path) && !passesTreasureEarly(g, path)) return make(spot, island, path);
    }
  }

  // Last resort: the plain shortest path to a treasure whose path length is in band.
  for (let t = 0; t < FALLBACK_TRIES; t++) {
    const { spot, island } = chooseT();
    const path = astar(g, S, spot);
    if (path && inBand(pathLength(g, path)) && !doublesBack(g, path) && !passesTreasureEarly(g, path)) return make(spot, island, path);
  }
  return null;
}

export const HOME_MIN = 50; // m; closer than this to home there's nothing to walk

/**
 * The walk home (design 5.6): the plain shortest route from the player to the street nearest home, treasure at the end.
 * Tier (reward) by length, using the same minutes-at-WALK_SPEED scale as journeys. 'uncharted' if either end is off the map,
 * 'home' if already there, null if no route.
 */
export function planHomeJourney(g: Graph, player: { x: number; y: number }, home: { x: number; y: number }, seed: number): Journey | 'uncharted' | 'home' | null {
  const [a, b] = [nearestNode(g, player.x, player.y), nearestNode(g, home.x, home.y)];
  if (a.d > SNAP || b.d > SNAP) return 'uncharted';
  if (dist(g, a.node, b.node) < HOME_MIN) return 'home';
  const path = astar(g, a.node, b.node);
  if (!path) return null;
  const length = pathLength(g, path);
  const tier = (Object.keys(TIERS) as Tier[]).find((t) => length <= TIERS[t] * 60 * WALK_SPEED * (1 + BAND)) ?? 'long';
  return { seed, tier, start: a.node, spot: b.node, path, length };
}
