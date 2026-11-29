// Route → pirate compass directions (prototype-plan.md "Compass legs").
import type { Graph } from './graph.ts';
import { mulberry32, type Journey, type Tier } from './journey.ts';

export const TOLERANCE = 20; // m; a leg is straight while every route point stays this close to it
export const PACE = 0.75; // m per pace
export const MIN_LEG = 20; // m; shorter legs merge into the next one
export const SNAP = 50; // m; a waypoint (leg boundary) moves to the nearest intersection on the route within this distance
export const MAX_LANDMARKS: Record<Tier, number> = { short: 2, medium: 4, long: 6 };
export const LANDMARK_TURN = 45; // degrees; landmarks only where the route turns at least this much
export const COMPASS_POINTS: 8 | 16 = 8;
const COMPASS_16 = [
  'north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast',
  'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest',
];

export interface Point { x: number; y: number }
export interface Leg {
  /** Indices into the route's points. */
  from: number;
  to: number;
  dir: string;
  /** Length along the route, m. */
  length: number;
  paces: number;
  /** Sea landmark at this leg's end waypoint: [as first seen, when referred back to]. */
  landmark?: [string, string];
}

const segDist = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
};

const compass = (a: Point, b: Point, n: 8 | 16) => {
  const deg = (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI; // clockwise from north
  return COMPASS_16[((Math.round((deg * n) / 360) + n) % n) * (16 / n)];
};

/** `junction[i]` marks route points that are street intersections (waypoints snap to them). */
export function routeLegs(pts: Point[], tolerance = TOLERANCE, junction?: boolean[], snap = SNAP, points = COMPASS_POINTS): Leg[] {
  const along = [0];
  for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));

  // 1. Split: from i, reach the furthest j with every point between within tolerance of the line i-j.
  let spans: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; ) {
    let j = i + 1;
    for (let k = j + 1; k < pts.length; k++) {
      let ok = true;
      for (let m = i + 1; m < k && ok; m++) ok = segDist(pts[m], pts[i], pts[k]) <= tolerance;
      if (ok) j = k;
    }
    spans.push([i, j]);
    i = j;
  }

  // Snap each waypoint to the nearest intersection within `snap` m, staying between its neighbours.
  if (junction)
    for (let k = 0; k < spans.length - 1; k++) {
      const b = spans[k][1];
      if (junction[b]) continue;
      let best = -1, bd = snap;
      for (let m = spans[k][0] + 1; m < spans[k + 1][1]; m++) {
        const d = Math.hypot(pts[m].x - pts[b].x, pts[m].y - pts[b].y);
        if (junction[m] && d <= bd) (best = m), (bd = d);
      }
      if (best >= 0) spans[k][1] = spans[k + 1][0] = best;
    }

  // 2. Clean up: merge short legs into the next (the last one into the previous), then same-direction neighbours.
  const len = ([a, b]: [number, number]) => along[b] - along[a];
  for (let k = 0; k < spans.length && spans.length > 1; ) {
    if (len(spans[k]) >= MIN_LEG) k++;
    else if (k < spans.length - 1) spans.splice(k, 2, [spans[k][0], spans[k + 1][1]]);
    else spans.splice(k - 1, 2, [spans[k - 1][0], spans[k][1]]);
  }
  const dirOf = ([a, b]: [number, number]) => compass(pts[a], pts[b], points);
  spans = spans.reduce<[number, number][]>((out, s) => {
    const prev = out[out.length - 1];
    if (prev && dirOf(prev) === dirOf(s)) prev[1] = s[1];
    else out.push([...s]);
    return out;
  }, []);

  return spans.map((s) => ({
    from: s[0],
    to: s[1],
    dir: dirOf(s),
    length: len(s),
    paces: Math.max(10, Math.round(len(s) / PACE / 10) * 10),
  }));
}

// Sea landmarks the directions point at mid-journey: [as first seen, when referred back to].
export const LANDMARKS: [string, string][] = [
  ['the jagged rocks', 'the jagged rocks'],
  ['a pod of dolphins', 'the dolphins'],
  ['a whirlpool', 'the whirlpool'],
  ["the eagle's nest in the dead tree", "the eagle's nest"],
  ['an old shipwreck', 'the shipwreck'],
  ['a stone sea arch', 'the sea arch'],
  ['a sleeping sea turtle', 'the sea turtle'],
  ['a bobbing barrel', 'the barrel'],
  ['a kelp forest', 'the kelp forest'],
  ['a red buoy', 'the red buoy'],
  ['a sandbar', 'the sandbar'],
  ['a lone stone pillar', 'the stone pillar'],
  ['a giant clam', 'the giant clam'],
  ['a sea serpent', 'the sea serpent'],
  ['an old lighthouse', 'the lighthouse'],
  ['the skull rock', 'the skull rock'],
  ['a message in a bottle', 'the bottle'],
  ['a sunken anchor', 'the anchor'],
  ['a giant octopus', 'the octopus'],
  ['a waterspout', 'the waterspout'],
];

/**
 * Gives up to MAX_LANDMARKS[tier] waypoints a landmark: only intersections where the route turns at least
 * LANDMARK_TURN degrees (never the treasure). Seeded; no landmark repeats in a journey.
 */
export function addLandmarks(legs: Leg[], pts: Point[], junction: boolean[], tier: Tier, seed: number): Leg[] {
  const heading = (l: Leg) => Math.atan2(pts[l.to].x - pts[l.from].x, pts[l.to].y - pts[l.from].y);
  const eligible = legs.slice(0, -1).filter((l, i) => {
    const turn = Math.abs(((heading(legs[i + 1]) - heading(l)) * 180) / Math.PI) % 360;
    return junction[l.to] && Math.min(turn, 360 - turn) >= LANDMARK_TURN;
  });
  const rand = mulberry32(seed);
  const pool = [...LANDMARKS];
  for (let n = 0; n < MAX_LANDMARKS[tier] && eligible.length; n++)
    eligible.splice(Math.floor(rand() * eligible.length), 1)[0].landmark = pool.splice(Math.floor(rand() * pool.length), 1)[0];
  return legs;
}

export const LANDMARK_OFFSET = 20; // m; landmarks sit this far off the corner, on the outside of the turn, clear of the street

/** Where each landmark sits on the sea: map meters (x east, y north) and its short name. */
export function landmarkSpots(legs: Leg[], pts: Point[]) {
  return legs.flatMap((l, i) => {
    if (!l.landmark || !legs[i + 1]) return [];
    const p = pts[l.to];
    const unit = (q: Point) => {
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      return { x: (q.x - p.x) / d, y: (q.y - p.y) / d };
    };
    const [u, v] = [unit(pts[l.from]), unit(pts[legs[i + 1].to])];
    const out = { x: -(u.x + v.x), y: -(u.y + v.y) };
    const n = Math.hypot(out.x, out.y) || 1;
    return [{ name: l.landmark[1], x: p.x + (out.x / n) * LANDMARK_OFFSET, y: p.y + (out.y / n) * LANDMARK_OFFSET }];
  });
}

export const ISLAND_EVERY = 250; // m of route between procedural journey islands
export const ISLAND_OFFSET = 50; // m off the route to an island's centre
export const ISLAND_CLEAR = 15; // m; an island's edge stays this far from every street on the route

/**
 * Procedural islands along a journey (design 4.2): one every ISLAND_EVERY m of route, ISLAND_OFFSET m to a seeded side,
 * kept clear of the whole route and of `avoid` points (landmarks, other islands) by `radius(seed)` + ISLAND_CLEAR.
 * Returns map meters and each island's seed.
 */
export function islandSpots(pts: Point[], seed: number, radius: (seed: number) => number, avoid: Point[] = []) {
  const rand = mulberry32(seed ^ 0x51a7d);
  const out: (Point & { seed: number })[] = [];
  let next = ISLAND_EVERY / 2;
  let along = 0;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    for (; next <= along + len; next += ISLAND_EVERY) {
      const t = (next - along) / (len || 1);
      const [ux, uy] = [(b.x - a.x) / (len || 1), (b.y - a.y) / (len || 1)];
      const s = rand() < 0.5 ? 1 : -1, isle = (rand() * 2 ** 31) | 0, r = radius(isle);
      for (const side of [s, -s]) {
        const p = { x: a.x + (b.x - a.x) * t - uy * side * (ISLAND_OFFSET + r - 18), y: a.y + (b.y - a.y) * t + ux * side * (ISLAND_OFFSET + r - 18) };
        const clear = pts.every((q, k) => k === 0 || segDist(p, pts[k - 1], q) >= r + ISLAND_CLEAR) &&
          [...avoid, ...out].every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= r + 40);
        if (clear) {
          out.push({ ...p, seed: isle });
          break;
        }
      }
    }
    along += len;
  }
  return out;
}

const TEMPLATES = [
  (p: number, d: string) => `Then ${p} paces ${d}.`,
  (p: number, d: string) => `Bear ${d} for ${p} paces.`,
  (p: number, d: string) => `Head ${d}, ${p} paces.`,
];

/**
 * One line per leg; the last ends "...and X marks the spot." A landmark at a waypoint reads either
 * "..., until you see <landmark>." on the leg reaching it, or "At <landmark>, turn <dir> for N paces." on the next leg.
 */
export function directionsText(legs: Leg[]): string[] {
  return legs.map((l, i) => {
    const prev = legs[i - 1]?.landmark;
    let line =
      prev && i % 2 === 0 ? `At ${prev[1]}, turn ${l.dir} for ${l.paces} paces.`
      : i === 0 ? `Walk ${l.paces} paces ${l.dir}.`
      : TEMPLATES[(i - 1) % TEMPLATES.length](l.paces, l.dir);
    if (l.landmark && i % 2 === 0 && i < legs.length - 1) line = `${line.slice(0, -1)}, until you see ${l.landmark[0]}.`;
    return i === legs.length - 1 ? `${line.slice(0, -1)}, and X marks the spot.` : line;
  });
}

/** A journey's route points, compass legs (with landmarks) and direction lines, as the game and the preview show them. */
export function journeyLegs(g: Graph, j: Journey, tolerance = TOLERANCE, snap = SNAP, points = COMPASS_POINTS) {
  const pts = j.path.map((n) => ({ x: g.x[n], y: g.y[n] }));
  const junction = j.path.map((n) => g.adj[n].length >= 6); // 3+ streets meet
  const legs = addLandmarks(routeLegs(pts, tolerance, junction, snap, points), pts, junction, j.tier, j.seed);
  return { pts, legs, lines: directionsText(legs) };
}

/** Index of the leg whose straight segment (waypoint to waypoint) is nearest to `p`. */
export function currentLeg(legs: Leg[], pts: Point[], p: Point) {
  let best = 0, bestD = Infinity;
  legs.forEach((l, i) => {
    const [a, b] = [pts[l.from], pts[l.to]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (d < bestD) [best, bestD] = [i, d];
  });
  return best;
}
