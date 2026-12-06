// The journey loop (design.md 3, prototype step 9): pick a walk, follow the directions, the treasure glows near the end.
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';
import { toMeters, type LatLon } from './location/geo.ts';
import { LOST_SIGNAL, WEAK_SIGNAL, type Fix, type LocationService } from './location/location-service.ts';
import type { HomeMap } from './map/map.ts';
import { currentLeg, islandSpots, journeyLegs, landmarkSpots } from './routing/directions.ts';
import { islandRadius } from './islands.ts';
import type { Graph } from './routing/graph.ts';
import { planHomeJourney, planJourney, TIERS, type Journey, type Tier } from './routing/journey.ts';
import { chestGold, consolationGold, DIG_RADIUS, MIN_MINUTES, MIN_PROGRESS, pirateStash, progress, REPUTATION } from './rewards.ts';
import { GLOW_RANGE } from './sea.ts';

/** What survives a restart: the journey itself, its straight-line start distance (for giving up) and whether it has glowed yet. */
export interface ActiveJourney {
  journey: Journey;
  startDist: number;
  glowed: boolean;
  /** Date.now() at the start; older saves lack it. */
  startedAt?: number;
  /** Node count of the map it was planned on; a re-baked map changes it. */
  mapNodes: number;
}

const SAVE_KEY = 'journey';
const LAST_SPOT_KEY = 'lastSpot';
const HOME_KEY = 'home';
const PURSE_KEY = 'purse';

const css = (el: HTMLElement, style: string) => ((el.style.cssText = style), el);
const button = (label: string, onclick: () => void) => {
  const b = Object.assign(document.createElement('button'), { textContent: label, onclick });
  return css(b, 'font:bold 16px system-ui;padding:10px 14px;border:2px solid #5b3a1a;border-radius:10px;background:#f4e4c1;color:#3b2410;flex:1');
};

interface SeaHooks {
  setJourney(j?: { landmarks: { name: string; x: number; y: number }[]; islands: { name: string; x: number; y: number; seed: number; kind: string }[]; treasure: { x: number; y: number } }): void;
}

export async function createJourneyFlow(loc: LocationService, map: HomeMap, g: Graph, sea: SeaHooks) {
  let active: ActiveJourney | undefined;
  let lastSpot = Number((await Preferences.get({ key: LAST_SPOT_KEY })).value ?? NaN);
  let route: ReturnType<typeof journeyLegs> | undefined;
  let leg = 0;
  let mapOpen = false;
  let confirmGiveUp = 0; // time of the first Give up tap; a second tap within 3 s confirms
  const purse: { gold: number; rep: number } = JSON.parse((await Preferences.get({ key: PURSE_KEY })).value ?? '{"gold":0,"rep":0}');

  // HUD: top bar of buttons, a toast line, a signal flag; the map view is a full-screen parchment panel.
  // The HUD stacks in one fixed column, so rows never overlap whatever the label wrapping.
  const hud = css(document.createElement('div'), 'position:fixed;left:8px;right:8px;top:calc(8px + env(safe-area-inset-top));display:flex;flex-direction:column;gap:6px;pointer-events:none');
  const top = css(document.createElement('div'), 'display:flex;gap:6px;pointer-events:auto');
  top.id = 'hud';
  const row2 = css(document.createElement('div'), 'display:flex;gap:6px;align-items:center;pointer-events:auto');
  const purseEl = css(document.createElement('div'), 'flex:2;font:bold 16px system-ui;color:#3b2410;background:#f4e4c1cc;border-radius:10px;padding:10px 12px');
  purseEl.id = 'purse';
  const digBtn = button('Dig', dig);
  digBtn.style.background = '#e8b84a';
  // North-up compass rose for the map view (the sea view has its 3D compass).
  const rose = css(document.createElement('div'), 'width:48px;height:48px;border-radius:50%;border:3px solid #5b3a1a;background:#f4e4c1;flex:none;box-sizing:border-box');
  rose.id = 'map-compass';
  rose.innerHTML = `<svg viewBox="-24 -24 48 48" width="100%" height="100%" style="display:block"><polygon points="0,-19 5,0 -5,0" fill="#c0392b"/><polygon points="0,19 5,0 -5,0" fill="#5b3a1a"/><text y="-8" font-size="9" font-weight="bold" fill="#fff" text-anchor="middle" dominant-baseline="central">N</text></svg>`;
  // Set home / Go home (design 4.6): the first tap saves where you stand, the second charts the way back with a treasure there.
  let home: LatLon | undefined = JSON.parse((await Preferences.get({ key: HOME_KEY })).value ?? 'null') ?? undefined;
  const homeBtn = button('', () => (home ? start('home') : setHome()));
  homeBtn.id = 'home';
  row2.append(purseEl, homeBtn, digBtn, rose);
  const popup = css(document.createElement('div'), 'position:fixed;left:24px;right:24px;top:30%;display:none;flex-direction:column;gap:12px;padding:20px;border:3px solid #5b3a1a;border-radius:14px;background:#f4e4c1;font:18px Georgia,serif;color:#3b2410;text-align:center;box-shadow:0 6px 24px #0008');
  popup.id = 'chest';
  const toast = css(document.createElement('div'), 'font:15px system-ui;color:#fff;text-align:center;text-shadow:0 1px 3px #000');
  toast.id = 'toast';
  const signal = css(document.createElement('div'), 'align-self:flex-start;font:bold 13px system-ui;padding:4px 8px;border-radius:6px;display:none');
  signal.id = 'signal';
  const mapView = css(document.createElement('div'), 'position:fixed;inset:0;background:#f4e4c1;display:none;flex-direction:column;padding:0 12px 12px;box-sizing:border-box;font:16px Georgia,serif;color:#3b2410');
  mapView.id = 'map-view';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.style.cssText = 'flex:1;min-height:0;width:100%';
  const list = css(document.createElement('ol'), 'margin:8px 0 0;padding-left:24px;max-height:40%;overflow:auto');
  list.id = 'directions';
  mapView.append(svg, list);
  hud.append(top, row2, toast, signal);
  document.body.append(mapView, hud, popup);

  let toastTimer = 0;
  const say = (text: string, ms = 4000) => {
    toast.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => (toast.textContent = ''), ms);
  };

  const here = (fix = loc.last) => fix && toMeters(map.origin, fix);
  const save = () => (active ? Preferences.set({ key: SAVE_KEY, value: JSON.stringify(active) }) : Preferences.remove({ key: SAVE_KEY }));

  const renderPurse = () => (purseEl.textContent = `${purse.gold.toLocaleString('en-US')} gold · ${purse.rep} reputation`);
  renderPurse();

  function award(gold: number, rep: number, text: string) {
    purse.gold += gold;
    purse.rep += rep;
    void Preferences.set({ key: PURSE_KEY, value: JSON.stringify(purse) });
    renderPurse();
    popup.replaceChildren(...(gold ? fanfare(gold, rep > 0) : []), Object.assign(document.createElement('div'), { textContent: text }), button('Aye!', () => (popup.style.display = 'none')));
    popup.style.display = 'flex';
    show(undefined);
    void save();
  }

  // Chest fanfare: the lid flies open, coins burst out, the gold counts up, three heavy buzzes. Smaller for a consolation chest.
  function fanfare(gold: number, full: boolean) {
    const box = css(document.createElement('div'), 'position:relative;height:120px');
    box.innerHTML = `<svg viewBox="-60 -50 120 100" height="120" style="overflow:visible">
      <rect x="-40" y="-5" width="80" height="45" rx="6" fill="#8b5a2b" stroke="#3b2410" stroke-width="4"/>
      <rect x="-8" y="2" width="16" height="16" rx="3" fill="#e8b84a" stroke="#3b2410" stroke-width="3"/>
      <ellipse cx="0" cy="-5" rx="34" ry="8" fill="#ffd54a"/>
      <g class="lid"><path d="M-40,-5 Q0,-40 40,-5 Z" fill="#a0692f" stroke="#3b2410" stroke-width="4"/></g></svg>`;
    const amount = css(document.createElement('div'), `font:bold ${full ? 34 : 26}px Georgia,serif;color:#b8860b`);
    amount.id = 'chest-gold';
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lid = box.querySelector<SVGGElement>('.lid')!;
    lid.style.transformOrigin = '40px -5px';
    lid.style.transformBox = 'view-box';
    if (still) amount.textContent = `+${gold.toLocaleString('en-US')} gold`;
    else {
      lid.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(10deg)', offset: 0.2 }, { transform: 'rotate(0)', offset: 0.35 }, { transform: 'rotate(75deg)' }], { duration: 700, easing: 'ease-out', fill: 'forwards' });
      popup.animate([{ transform: 'scale(0.6)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
      for (let i = 0; i < (full ? 28 : 10); i++) {
        const coin = css(document.createElement('div'), 'position:absolute;left:50%;top:45%;width:16px;height:16px;margin:-8px;border-radius:50%;background:#ffd54a;border:2px solid #b8860b;pointer-events:none');
        box.append(coin);
        const [dx, dy] = [(Math.random() - 0.5) * 300, -80 - Math.random() * 160];
        coin.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${dx * 0.6}px,${dy}px)`, opacity: 1, offset: 0.45 }, { transform: `translate(${dx}px,${dy + 260}px)`, opacity: 0 }],
          { duration: 1300 + Math.random() * 500, delay: 300 + Math.random() * 300, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' });
      }
      const t0 = performance.now();
      const count = (now: number) => {
        const k = Math.min(1, (now - t0 - 300) / 1200);
        amount.textContent = `+${Math.round(gold * Math.max(0, k) ** 0.5).toLocaleString('en-US')} gold`;
        if (k < 1) requestAnimationFrame(count);
      };
      requestAnimationFrame(count);
    }
    for (const ms of full ? [0, 180, 360] : [0]) setTimeout(() => void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => {}), ms);
    return [box, amount];
  }

  function dig() {
    const fix = loc.last;
    if (fix && fix.accuracy > LOST_SIGNAL) return say("The signal's too weak to dig.");
    const p = here(), end = route?.pts.at(-1);
    if (!p || !active || !end || Math.hypot(end.x - p.x, end.y - p.y) > DIG_RADIUS) return say('Nothing here but sand, matey.');
    const tier = active.journey.tier;
    const gold = chestGold(tier, Math.random);
    award(gold, REPUTATION[tier], `You dug up ${gold.toLocaleString('en-US')} gold from ${pirateStash(Math.random)}! +${REPUTATION[tier]} reputation.`);
  }

  function renderHud() {
    top.replaceChildren(
      ...(active
        ? [button(mapOpen ? 'Ship' : 'Map', () => ((mapOpen = !mapOpen), renderHud(), renderMap())), button('Give up', giveUp)]
        : (Object.keys(TIERS) as Tier[]).map((t) => button(`${t[0].toUpperCase()}${t.slice(1)} (${TIERS[t]} min)`, () => start(t)))),
    );
    mapView.style.display = rose.style.display = mapOpen && active ? 'flex' : 'none';
    homeBtn.textContent = home ? 'Go home' : 'Set home';
    homeBtn.style.display = active ? 'none' : '';
    toast.style.color = mapOpen && active ? '#3b2410' : '#fff'; // readable on the parchment too
    toast.style.textShadow = mapOpen && active ? 'none' : '0 1px 3px #000';
    mapView.style.paddingTop = `${row2.getBoundingClientRect().bottom + 8}px`; // below the buttons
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

  // What the sea shows for a journey: landmarks, the treasure's fill island (if any), and procedural islands along the way.
  const poiSpots = map.islands.filter((i) => i.kind !== 'fill');
  function journeyProps(j: Journey, r: NonNullable<typeof route>) {
    const landmarks = landmarkSpots(r.legs, r.pts);
    const home = map.islands.find((i) => i.id === j.islandId && i.kind === 'fill');
    const treasureIsle = home ? [{ ...home, name: home.id }] : [];
    const along = islandSpots(r.pts, j.seed, islandRadius, [...landmarks, ...poiSpots, ...treasureIsle]).map((p, k) => ({ ...p, name: `journey ${k}`, kind: 'fill' }));
    return { landmarks, islands: [...treasureIsle, ...along], treasure: r.pts.at(-1)! };
  }

  function show(a: ActiveJourney | undefined) {
    active = a;
    route = a && journeyLegs(g, a.journey);
    sea.setJourney(a && route && journeyProps(a.journey, route));
    if (!a) mapOpen = false;
    renderHud();
    onFix(loc.last);
  }

  function setHome() {
    const fix = loc.last;
    if (!fix) return say('Waiting for a GPS fix...');
    if (fix.accuracy > LOST_SIGNAL) return say('The signal is too weak to mark home.');
    home = { lat: fix.lat, lon: fix.lon };
    void Preferences.set({ key: HOME_KEY, value: JSON.stringify(home) });
    renderHud();
    say('Home port marked! Tap Go home when ye want the way back.');
  }

  function start(tier: Tier | 'home') {
    const p = here();
    if (!p) return say('Waiting for a GPS fix...');
    if (loc.last!.accuracy > LOST_SIGNAL) return say('The signal is too weak to chart a course.');
    const seed = (Math.random() * 2 ** 31) | 0;
    const j = tier === 'home' ? planHomeJourney(g, p, toMeters(map.origin, home!), seed) : planJourney(g, map.islands, p, tier, seed, Number.isNaN(lastSpot) ? undefined : lastSpot);
    if (j === 'uncharted') return say("Uncharted waters! Ye've sailed off the chart; restart the game to chart these waters.");
    if (j === 'home') return say("Ye're already home, matey.");
    if (!j) return say(tier === 'home' ? 'No course home found from here.' : 'No course found from here. Try another length.');
    if (tier === 'home') {
      home = undefined; // used up: the next tap marks a new home
      void Preferences.remove({ key: HOME_KEY });
    } else {
      lastSpot = j.spot;
      void Preferences.set({ key: LAST_SPOT_KEY, value: String(j.spot) });
    }
    show({ journey: j, startDist: Math.hypot(g.x[j.spot] - p.x, g.y[j.spot] - p.y), glowed: false, mapNodes: map.nodes.length, startedAt: Date.now() });
    void save();
    mapOpen = true; // open on the directions first
    renderHud();
    renderMap();
    say(tier === 'home' ? 'The way home! Treasure awaits at yer home port.' : 'A treasure map! Follow the directions.');
  }

  function giveUp() {
    if (!active) return;
    if (Date.now() - confirmGiveUp > 3000) {
      confirmGiveUp = Date.now();
      return say('Give up and dig where you stand? Tap Give up again.', 3000);
    }
    const p = here(), end = route!.pts.at(-1)!;
    const share = progress(active.startDist, p ? Math.hypot(end.x - p.x, end.y - p.y) : Infinity);
    const minutes = (Date.now() - (active.startedAt ?? 0)) / 60000;
    const gold = consolationGold(active.journey.tier, share, minutes, Math.random);
    const pct = `(${Math.round(share * 100)}% of the way there.)`;
    award(gold, 0, gold ? `You dug where you stand and hauled up a small chest from the sea floor: ${gold.toLocaleString('en-US')} gold. ${pct}`
      : `Ye barely left port, matey: nothing down there but sand. Walk at least ${MIN_MINUTES} minutes and ${MIN_PROGRESS * 100}% of the way for a chest. ${pct}`);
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
      say('The treasure glows! Dig here.');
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
