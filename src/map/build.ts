// Turns an Overpass answer into the game map: walkable street graph + islands around an origin.
// Shared by the app (live download at startup, map.ts) and scripts/bake-map.ts.
import { toMeters, type LatLon } from '../location/geo.ts';
import type { HomeMap, Island } from './map.ts';

export const RADIUS = 3000; // m
const CELL = 250; // island grid, m
const SNAP = 60; // max POI-to-graph distance, m
const SPACING = 150; // min distance between islands, m

const HIGHWAYS = 'footway|path|pedestrian|steps|living_street|residential|unclassified|service|tertiary|secondary|primary|track|cycleway';
// Island POI kinds, best first: [tag key, value regex, kind name].
const POIS: [string, string, string][] = [
  ['natural', 'peak', 'peak'],
  ['tourism', 'viewpoint', 'viewpoint'],
  ['historic', '.', 'historic'],
  ['tourism', 'attraction', 'attraction'],
  ['tourism', 'artwork', 'artwork'],
  ['amenity', 'fountain', 'fountain'],
  ['natural', 'water', 'water'],
  ['leisure', 'nature_reserve', 'nature_reserve'],
  ['leisure', 'park', 'park'],
  ['leisure', 'garden', 'garden'],
  ['leisure', 'playground', 'playground'],
  ['amenity', 'library', 'library'],
];

export interface El { type: string; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string>; center?: LatLon }

// Separately mapped sidewalks and crossings are skipped: OSM roads are walkable unless tagged foot=no, and keeping
// both would give parallel lines the router treats as different streets.
export function overpassQuery(origin: LatLon) {
  const around = `(around:${RADIUS},${origin.lat},${origin.lon})`;
  return `[out:json][timeout:180];
way["highway"~"^(${HIGHWAYS})$"]["service"!~"^(driveway|parking_aisle)$"]["footway"!~"^(sidewalk|crossing)$"]["foot"!="no"]["access"!~"^(private|no)$"]${around};
out body; >; out skel qt;
(${POIS.map(([k, v]) => `nwr["${k}"~"^(${v})"]["name"]${around};`).join('')});
out center tags;`;
}

export function buildMap(els: El[], origin: LatLon): HomeMap & { dropped: number } {
  // Graph from every node the walkable ways use.
  const coords = new Map<number, LatLon>();
  for (const e of els) if (e.type === 'node' && !e.tags) coords.set(e.id, { lat: e.lat!, lon: e.lon! });
  const index = new Map<number, number>();
  const pts: { x: number; y: number }[] = [];
  const adj: number[][] = [];
  const edgeSet = new Set<string>();
  const idx = (id: number) => {
    let i = index.get(id);
    if (i === undefined) {
      i = pts.length;
      index.set(id, i);
      pts.push(toMeters(origin, coords.get(id)!));
      adj.push([]);
    }
    return i;
  };
  for (const e of els) {
    if (e.type !== 'way' || !e.tags?.highway) continue;
    for (let k = 1; k < e.nodes!.length; k++) {
      const a = idx(e.nodes![k - 1]), b = idx(e.nodes![k]);
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      if (a === b || edgeSet.has(key)) continue;
      edgeSet.add(key);
      adj[a].push(b);
      adj[b].push(a);
    }
  }

  // Keep the largest connected component so every route can succeed.
  const comp = new Int32Array(pts.length).fill(-1);
  let best = -1, bestSize = 0;
  for (let s = 0; s < pts.length; s++) {
    if (comp[s] >= 0) continue;
    const stack = [s];
    comp[s] = s;
    let size = 0;
    while (stack.length) {
      const n = stack.pop()!;
      size++;
      for (const m of adj[n]) if (comp[m] < 0) (comp[m] = s), stack.push(m);
    }
    if (size > bestSize) (best = s), (bestSize = size);
  }
  const remap = new Int32Array(pts.length).fill(-1);
  const nodes: [number, number][] = [];
  pts.forEach((p, i) => {
    if (comp[i] === best) (remap[i] = nodes.length), nodes.push([Math.round(p.x), Math.round(p.y)]);
  });
  const edges: [number, number][] = [];
  for (const key of edgeSet) {
    const [a, b] = key.split(',').map(Number);
    if (remap[a] >= 0) edges.push([remap[a], remap[b]]);
  }

  // Islands: per 250 m cell the best POI snapped to the graph, else a seeded fill node; 150 m apart.
  const cellOf = (x: number, y: number) => `${Math.floor(x / CELL)}_${Math.floor(y / CELL)}`;
  const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const nearestNode = (x: number, y: number) => {
    let bi = -1, bd = Infinity;
    nodes.forEach(([nx, ny], i) => {
      const d = Math.hypot(nx - x, ny - y);
      if (d < bd) (bi = i), (bd = d);
    });
    return { i: bi, d: bd };
  };

  const candidates: (Omit<Island, 'id' | 'seed'> & { cell: string; rank: number })[] = [];
  for (const e of els) {
    const rank = e.tags?.name ? POIS.findIndex(([k, v]) => new RegExp(`^(${v})`).test(e.tags![k] ?? '')) : -1;
    const at = e.center ?? (e.lat !== undefined ? { lat: e.lat, lon: e.lon! } : undefined);
    if (rank < 0 || !at) continue;
    const p = toMeters(origin, at);
    if (Math.hypot(p.x, p.y) > RADIUS) continue;
    const snap = nearestNode(p.x, p.y);
    if (snap.d > SNAP) continue;
    candidates.push({ x: Math.round(p.x), y: Math.round(p.y), kind: POIS[rank][2], name: e.tags!.name, spotNode: snap.i, cell: cellOf(p.x, p.y), rank });
  }
  candidates.sort((a, b) => a.rank - b.rank || a.spotNode - b.spotNode);

  const islands: Island[] = [];
  const taken = new Set<string>();
  const place = (c: Omit<Island, 'id' | 'seed'>, cell: string) => {
    if (taken.has(cell) || islands.some((i) => Math.hypot(i.x - c.x, i.y - c.y) < SPACING)) return;
    taken.add(cell);
    islands.push({ id: cell, seed: hash(cell), ...c });
  };
  for (const { cell, rank: _, ...c } of candidates) place(c, cell);

  const byCell = new Map<string, number[]>();
  nodes.forEach(([x, y], i) => {
    if (Math.hypot(x, y) > RADIUS) return;
    const c = cellOf(x, y);
    byCell.set(c, [...(byCell.get(c) ?? []), i]);
  });
  for (const [cell, ids] of [...byCell].sort(([a], [b]) => a.localeCompare(b))) {
    const n = ids[hash(cell) % ids.length];
    place({ x: nodes[n][0], y: nodes[n][1], kind: 'fill', spotNode: n }, cell);
  }

  return { origin, attribution: '© OpenStreetMap contributors', nodes, edges, islands, dropped: pts.length - nodes.length };
}
