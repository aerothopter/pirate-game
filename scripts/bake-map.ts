// Bakes the dev/test map around HOME to public/map/home.json (the app itself downloads its map at startup: src/map/map.ts).
// Run: node scripts/bake-map.ts   (set OVERPASS_URL to use another Overpass mirror)
import { writeFileSync } from 'node:fs';
import type { LatLon } from '../src/location/geo.ts';
import { buildMap, overpassQuery } from '../src/map/build.ts';

const HOME: LatLon = { lat: 32.7678, lon: -117.093 };
const OVERPASS_URL = process.env.OVERPASS_URL ?? 'https://overpass-api.de/api/interpreter';

console.log(`Querying ${OVERPASS_URL} ...`);
const res = await fetch(OVERPASS_URL, { method: 'POST', headers: { 'User-Agent': 'pirate-game-map-bake' }, body: new URLSearchParams({ data: overpassQuery(HOME) }) });
if (!res.ok) throw new Error(`Overpass ${res.status}: ${await res.text()}`);
const { dropped, ...out } = buildMap((await res.json()).elements, HOME);
const json = JSON.stringify(out);
writeFileSync(new URL('../public/map/home.json', import.meta.url), json);
console.log(`${out.nodes.length} nodes, ${out.edges.length} edges (dropped ${dropped} off the main graph), ` +
  `${out.islands.length} islands (${out.islands.filter((i) => i.kind !== 'fill').length} POI), ${(json.length / 1e6).toFixed(2)} MB`);
