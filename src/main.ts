import { installErrorLog } from './debug/error-log.ts';
import { BUNDLE_VERSION } from './live-update.ts'; // early, so a bundle that breaks later still gets the next fix
import * as THREE from 'three';
import { createLocationService } from './location/location-service.ts';
import { createOverlay } from './debug/overlay.ts';
import { loadBakedMap, loadLiveMap } from './map/map.ts';
import { MockSource } from './location/mock-source.ts';
import { createSea, SHIP_SCALES } from './sea.ts';
import { watchHeading } from './heading.ts';
import { createJourneyFlow } from './journey-flow.ts';
import { buildGraph } from './routing/graph.ts';

installErrorLog();

export const locationService = createLocationService();
locationService.start();
// The mock (desk playtests, Playwright) plays on the baked test map; real GPS (phone, ?gps) downloads the map where you are.
export const homeMap = locationService.source instanceof MockSource ? loadBakedMap() : loadLiveMap(locationService);

// shortcut: overlay ships in every build during the prototype (crash logs matter on the phone); gate it before a store release.
const overlayFrame = createOverlay(locationService, homeMap);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.info.autoReset = false; // sea.update resets it, so stats cover the sea and compass passes together
document.body.appendChild(renderer.domElement);
const resize = () => renderer.setSize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();

const sea = createSea(renderer, locationService, await homeMap);
watchHeading((h) => (sea.deviceHeading = h));

// Playtest knob: cycle the ship's scale from the debug overlay; remembered on this device.
const SCALE_KEY = 'shipScale';
const scaleLabel = (s: number) => `Scale 1:${Math.round(1 / s)}`;
let scale = Number(localStorage.getItem(SCALE_KEY)) || SHIP_SCALES[2];
sea.setShipScale(scale);
const scaleBtn = Object.assign(document.createElement('button'), {
  textContent: scaleLabel(scale),
  onclick: () => {
    scale = SHIP_SCALES[(SHIP_SCALES.indexOf(scale) + 1) % SHIP_SCALES.length];
    sea.setShipScale(scale);
    localStorage.setItem(SCALE_KEY, String(scale));
    scaleBtn.textContent = scaleLabel(scale);
  },
});
scaleBtn.style.cssText = 'font:12px monospace;margin:2px 0 0 4px';
document.getElementById('debug-overlay')!.append(scaleBtn, Object.assign(document.createElement('div'), { textContent: `Build ${BUNDLE_VERSION}` }));

const journeys = await createJourneyFlow(locationService, await homeMap, buildGraph(await homeMap), sea);
if (import.meta.env.DEV) Object.assign(window, { __sea: Object.assign(sea, { renderer }), __journey: journeys }); // for Playwright and the console

// Render at most 30 fps (battery and heat while walking).
const shipChannel = import.meta.env.DEV ? new BroadcastChannel('ship') : undefined; // preview.html draws the live ship from this
const FRAME = 1000 / 30;
let last = 0;
renderer.setAnimationLoop((now) => {
  if (now - last < FRAME - 1) return;
  sea.update(Math.min((now - last) / 1000, 0.1));
  last = now;
  shipChannel?.postMessage({ x: sea.ship.position.x, z: sea.ship.position.z });
  overlayFrame(`${renderer.info.render.calls} draw calls, ${renderer.info.render.triangles} tris`);
});
