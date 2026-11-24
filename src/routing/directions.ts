// Route → pirate compass directions (prototype-plan.md "Compass legs").
export const TOLERANCE = 15; // m; a leg is straight while every route point stays this close to it
export const PACE = 0.75; // m per pace
export const MIN_LEG = 20; // m; shorter legs merge into the next one
export const SNAP = 25; // m; a waypoint (leg boundary) moves to the nearest intersection on the route within this distance
export const COMPASS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];

export interface Point { x: number; y: number }
export interface Leg {
  /** Indices into the route's points. */
  from: number;
  to: number;
  dir: string;
  /** Length along the route, m. */
  length: number;
  paces: number;
}

const segDist = (p: Point, a: Point, b: Point) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
};

const compass = (a: Point, b: Point) => {
  const deg = (Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI; // clockwise from north
  return COMPASS[(Math.round(deg / 45) + 8) % 8];
};

/** `junction[i]` marks route points that are street intersections (waypoints snap to them). */
export function routeLegs(pts: Point[], tolerance = TOLERANCE, junction?: boolean[], snap = SNAP): Leg[] {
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
  const dirOf = ([a, b]: [number, number]) => compass(pts[a], pts[b]);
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

const TEMPLATES = [
  (p: number, d: string) => `Then ${p} paces ${d}.`,
  (p: number, d: string) => `Bear ${d} for ${p} paces.`,
  (p: number, d: string) => `Head ${d}, ${p} paces.`,
];

/** One line per leg; the last ends "...and X marks the spot." */
export function directionsText(legs: Leg[]): string[] {
  return legs.map((l, i) => {
    const line = i === 0 ? `Walk ${l.paces} paces ${l.dir}.` : TEMPLATES[(i - 1) % TEMPLATES.length](l.paces, l.dir);
    return i === legs.length - 1 ? `${line.slice(0, -1)}, and X marks the spot.` : line;
  });
}
