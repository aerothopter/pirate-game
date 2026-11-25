// The journey loop (design.md 3, prototype step 9): pick a walk, follow the directions, the treasure glows near the end.
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { toMeters } from './location/geo.ts';
import { LOST_SIGNAL, WEAK_SIGNAL, type Fix, type LocationService } from './location/location-service.ts';
import type { HomeMap } from './map/map.ts';
import { currentLeg, journeyLegs, landmarkSpots } from './routing/directions.ts';
import type { Graph } from './routing/graph.ts';
import { planJourney, TIERS, type Journey, type Tier } from './routing/journey.ts';
import { GLOW_RANGE } from './sea.ts';

/** What survives a restart: the journey itself, its straight-line start distance (for giving up) and whether it has glowed yet. */
export interface ActiveJourney {
  journey: Journey;
  startDist: number;
  glowed: boolean;
  /** Node count of the map it was planned on; a re-baked map changes it. */
  mapNodes: number;
}

const SAVE_KEY = 'journey';
const LAST_SPOT_KEY = 'lastSpot';

const css = (el: HTMLElement, style: string) => ((el.style.cssText = style), el);
const button = (label: string, onclick: () => void) => {
  const b = Object.assign(document.createElement('button'), { textContent: label, onclick });
  return css(b, 'font:bold 16px system-ui;padding:10px 14px;border:2px solid #5b3a1a;border-radius:10px;background:#f4e4c1;color:#3b2410;flex:1');
};

interface SeaHooks {
  setJourney(j?: { landmarks: { name: string; x: number; y: number }[]; treasure: { x: number; y: number } }): void;
}

export async function createJourneyFlow(loc: LocationService, map: HomeMap, g: Graph, sea: SeaHooks) {
  let active: ActiveJourney | undefined;
  let lastSpot = Number((await Preferences.get({ key: LAST_SPOT_KEY })).value ?? NaN);
  let route: ReturnType<typeof journeyLegs> | undefined;
  let leg = 0;
  let mapOpen = false;

  // HUD: top bar of buttons, a toast line, a signal flag; the map view is a full-screen parchment panel.
  const top = css(document.createElement('div'), 'position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top));display:flex;gap:6px');
  top.id = 'hud';
  const toast = css(document.createElement('div'), 'position:fixed;left:8px;right:8px;top:calc(64px + env(safe-area-inset-top));font:15px system-ui;color:#fff;text-align:center;text-shadow:0 1px 3px #000');
  toast.id = 'toast';
  const signal = css(document.createElement('div'), 'position:fixed;left:8px;top:calc(100px + env(safe-area-inset-top));font:bold 13px system-ui;padding:4px 8px;border-radius:6px;display:none');
  signal.id = 'signal';
  const mapView = css(document.createElement('div'), 'position:fixed;inset:0;background:#f4e4c1;display:none;flex-direction:column;padding:calc(64px + env(safe-area-inset-top)) 12px 12px;box-sizing:border-box;font:16px Georgia,serif;color:#3b2410');
  mapView.id = 'map-view';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'flex:1;min-height:0;width:100%';
  const list = css(document.createElement('ol'), 'margin:8px 0 0;padding-left:24px;max-height:40%;overflow:auto');
  list.id = 'directions';
  mapView.append(svg, list);
  document.body.append(mapView, top, toast, signal);

  let toastTimer = 0;
  const say = (text: string, ms = 4000) => {
    toast.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.textContent = ''), ms);
  };

  const here = (fix = loc.last) => fix && toMeters(map.origin, fix);
  const save = () => (active ? Preferences.set({ key: SAVE_KEY, value: JSON.stringify(active) }) : Preferences.remove({ key: SAVE_KEY }));

  function renderHud() {
    top.replaceChildren(
      ...(active
        ? [button(mapOpen ? 'Ship' : 'Map', () => ((mapOpen = !mapOpen), renderHud(), renderMap())), button('Give up', giveUp)]
        : (Object.keys(TIERS) as Tier[]).map((t) => button(`${t[0].toUpperCase()}${t.slice(1)} (${TIERS[t]} min)`, () => start(t)))),
    );
    mapView.style.display = mapOpen && active ? 'flex' : 'none';
  }

  // Map view: route (dashed compass legs over the walked streets), current leg highlighted, ship and X.
  function renderMap() {
    if (!mapOpen || !route || !active) return;
    const { pts, legs, lines } = route;
    const p = here();
    const xs = pts.map((q) => q.x), ys = pts.map((q) => -q.y);
    const [x0, y0] = [Math.min(...xs) - 80, Math.min(...ys) - 80];
    svg.setAttribute('viewBox', `${x0} ${y0} ${Math.max(...xs) + 80 - x0} ${Math.max(...ys) + 80 - y0}`);
    const end = pts.at(-1)!;
    svg.innerHTML = `<polyline points="${pts.map((q) => `${q.x},${-q.y}`).join(' ')}" stroke="#c9a66b" stroke-width="10" fill="none" stroke-linejoin="round"/>
      ${legs.map((l, i) => `<line x1="${pts[l.from].x}" y1="${-pts[l.from].y}" x2="${pts[l.to].x}" y2="${-pts[l.to].y}" stroke="${i === leg ? '#c0392b' : '#5b3a1a'}" stroke-width="${i === leg ? 9 : 5}" stroke-dasharray="16 10"/>`).join('')}
      ${legs.map((l, i) => `<circle cx="${pts[l.from].x}" cy="${-pts[l.from].y}" r="16" fill="#5b3a1a"/><text x="${pts[l.from].x}" y="${-pts[l.from].y}" font-size="18" fill="#f4e4c1" text-anchor="middle" dominant-baseline="central">${i + 1}</text>`).join('')}
      <text x="${end.x}" y="${-end.y}" font-size="56" fill="#c0392b" font-weight="bold" text-anchor="middle" dominant-baseline="central">X</text>
      ${p ? `<circle id="map-ship" cx="${p.x}" cy="${-p.y}" r="14" fill="#2471a3" stroke="#fff" stroke-width="4"/>` : ''}`;
    list.innerHTML = lines.map((t, i) => `<li${i === leg ? ' class="current" style="font-weight:bold;color:#c0392b"' : ''}>${t}</li>`).join('');
  }

  function show(a: ActiveJourney | undefined) {
    active = a;
    route = a && journeyLegs(g, a.journey);
    sea.setJourney(route && { landmarks: landmarkSpots(route.legs, route.pts), treasure: route.pts.at(-1)! });
    if (!a) mapOpen = false;
    renderHud();
    onFix(loc.last);
  }

  function start(tier: Tier) {
    const p = here();
    if (!p) return say('Waiting for a GPS fix...');
    if (loc.last!.accuracy > LOST_SIGNAL) return say('The signal is too weak to chart a course.');
    const j = planJourney(g, map.islands, p, tier, (Math.random() * 2 ** 31) | 0, Number.isNaN(lastSpot) ? undefined : lastSpot);
    if (j === 'uncharted') return say('Uncharted waters! Journeys only start near the baked map area.');
    if (!j) return say('No course found from here. Try another length.');
    lastSpot = j.spot;
    void Preferences.set({ key: LAST_SPOT_KEY, value: String(j.spot) });
    show({ journey: j, startDist: Math.hypot(g.x[j.spot] - p.x, g.y[j.spot] - p.y), glowed: false, mapNodes: map.nodes.length });
    void save();
    mapOpen = true; // open on the directions first
    renderHud();
    renderMap();
    say('A treasure map! Follow the directions.');
  }

  function giveUp() {
    show(undefined);
    void save();
    say('You abandoned the hunt.');
  }

  function onFix(fix?: Fix) {
    if (fix) {
      signal.style.display = fix.accuracy > WEAK_SIGNAL ? 'block' : 'none';
      const lost = fix.accuracy > LOST_SIGNAL;
      signal.textContent = lost ? `No signal (±${Math.round(fix.accuracy)} m): paused` : `Weak signal (±${Math.round(fix.accuracy)} m)`;
      signal.style.background = lost ? '#c0392b' : '#e67e22';
      signal.style.color = '#fff';
      if (lost) return;
    }
    const p = here(fix);
    if (!p || !route || !active) return;
    leg = currentLeg(route.legs, route.pts, p);
    const end = route.pts.at(-1)!;
    if (!active.glowed && Math.hypot(end.x - p.x, end.y - p.y) <= GLOW_RANGE) {
      active.glowed = true;
      void save();
      void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}); // no vibration motor on desktop
      say('The treasure glows! Dig nearby.');
    }
    renderMap();
  }

  loc.subscribe(onFix);
  // A saved journey stores graph node ids, so one saved before a map re-bake is dropped.
  const saved = (await Preferences.get({ key: SAVE_KEY })).value;
  const resumed = saved ? (JSON.parse(saved) as ActiveJourney) : undefined;
  const valid = resumed && resumed.mapNodes === map.nodes.length && resumed.journey.path.every((n) => n < map.nodes.length);
  show(valid ? resumed : undefined);
  if (resumed && !valid) void save();
  return {
    get active() {
      return active;
    },
    get route() {
      return route;
    },
    start,
    giveUp,
  };
}
