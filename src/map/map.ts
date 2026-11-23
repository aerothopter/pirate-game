import type { LatLon } from '../location/geo.ts';

/** Baked by scripts/bake-map.ts. Coordinates are whole meters east/north of `origin`. */
export interface Island {
  id: string;
  x: number;
  y: number;
  /** POI kind from the bake script's list, or 'fill'. */
  kind: string;
  name?: string;
  seed: number;
  /** Graph node index where this island's treasure is dug. */
  spotNode: number;
}

export interface HomeMap {
  origin: LatLon;
  attribution: string;
  nodes: [number, number][];
  edges: [number, number][];
  islands: Island[];
}

export async function loadMap(): Promise<HomeMap> {
  const res = await fetch(`${import.meta.env.BASE_URL}map/home.json`);
  if (!res.ok) throw new Error(`map load failed: ${res.status}`);
  return res.json();
}
