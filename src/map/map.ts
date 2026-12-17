import { distance, type LatLon } from '../location/geo.ts';
import type { Fix, LocationService } from '../location/location-service.ts';
import { buildMap, overpassQuery, RADIUS, type El } from './build.ts';

/** Built by build.ts. Coordinates are whole meters east/north of `origin`. */
export interface Island {
  id: string;
  x: number;
  y: number;
  /** POI kind from build.ts's list, or 'fill'. */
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

// Tried in order. overpass-api.de is often overloaded or rejecting requests (2026); a refused or busy answer comes
// without CORS headers, so the WebView sees it as a network error. The second server is a public mirror.
const OVERPASS_URLS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const CACHE_KEY = 'map-v1'; // bump when build.ts output changes, so phones drop maps built the old way
const REUSE = 1000; // m: the cached map is reused while the game starts within this of its centre
const FIX_ACCURACY = 100; // m: a rougher first fix would put the map's centre in the wrong place

/** The baked dev/test map around Zach's test point (scripts/bake-map.ts); preview.html and the mock source use it. */
export async function loadBakedMap(): Promise<HomeMap> {
  const res = await fetch(`${import.meta.env.BASE_URL}map/home.json`);
  if (!res.ok) throw new Error(`map load failed: ${res.status}`);
  return res.json();
}

/**
 * The map around where the player starts: the cached one if it is close enough, else downloaded from OSM via Overpass.
 * Shows progress, and on failure a message with Retry; resolves once a map is ready.
 * shortcut: one map per app start, so walking past ~3 km from where the game started leaves the map; reload the map then if it matters.
 */
export async function loadLiveMap(loc: LocationService): Promise<HomeMap> {
  const box = document.createElement('div');
  box.id = 'map-status';
  box.style.cssText = 'position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);width:min(80vw,320px);padding:16px;text-align:center;font:16px system-ui;color:#3b2410;background:#f4e4c1;border:3px solid #5b3a1a;border-radius:12px;z-index:10';
  const say = (text: string) => (box.innerHTML = `${text}<div style="font-size:12px;margin-top:8px">Map data © OpenStreetMap contributors</div>`);
  document.body.append(box);

  say('Waiting for a GPS fix...');
  let unsub = () => false;
  const fix = await new Promise<Fix>((res) => (unsub = loc.subscribe((f) => f.accuracy <= FIX_ACCURACY && res(f))));
  unsub();

  const cached = localStorage.getItem(CACHE_KEY);
  const map: HomeMap | undefined = cached ? JSON.parse(cached) : undefined;
  if (map && distance(map.origin, fix) < REUSE) return box.remove(), map;

  for (;;) {
    say(`Charting the waters within ${RADIUS / 1000} km of ye...<br>(downloading OSM map data, can take a minute)`);
    try {
      const origin = { lat: fix.lat, lon: fix.lon };
      // shortcut: browsers can't set User-Agent, so Overpass sees the WebView's; one query per new area keeps us well inside its usage policy.
      let els: El[] | undefined;
      for (const [i, url] of OVERPASS_URLS.entries()) {
        try {
          const res = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: overpassQuery(origin) }), signal: AbortSignal.timeout(180_000) });
          if (!res.ok) throw new Error(res.status === 429 || res.status === 504 ? 'the OSM server is busy' : `OSM server error ${res.status}`);
          els = (await res.json()).elements;
          break;
        } catch (e) {
          console.error('map download failed', url, e);
          if (i === OVERPASS_URLS.length - 1) throw e;
        }
      }
      if (!els) throw new Error('no OSM server answered'); // unreachable; keeps TypeScript happy
      const { dropped: _, ...built } = buildMap(els, origin);
      if (built.nodes.length < 2) throw new Error(`no walkable streets within ${RADIUS / 1000} km`);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(built));
      } catch (e) {
        console.warn('map cache full', e); // still playable, just downloads again next start
      }
      return box.remove(), built;
    } catch (e) {
      // A fetch TypeError is any failure to get an answer: offline, or a server that refused us (blocked by CORS).
      const why = e instanceof Error && e.name === 'TimeoutError' ? 'the OSM servers took too long' : e instanceof TypeError ? (navigator.onLine ? 'the OSM servers refused or dropped the request' : 'no connection') : String((e as Error).message ?? e);
      say(`Couldn't chart these waters: ${why}.<br><button style="font:bold 16px system-ui;margin-top:10px;padding:8px 16px;border:2px solid #5b3a1a;border-radius:10px;background:#e8b84a;color:#3b2410">Retry</button>`);
      await new Promise((res) => (box.querySelector('button')!.onclick = res));
    }
  }
}
