import { installErrorLog } from './debug/error-log.ts';
import * as THREE from 'three';
import { createLocationService } from './location/location-service.ts';
import { createOverlay } from './debug/overlay.ts';
import { loadMap } from './map/map.ts';
import { createSea } from './sea.ts';

installErrorLog();

export const locationService = createLocationService();
locationService.start();
export const homeMap = loadMap();

// shortcut: overlay ships in every build during the prototype (crash logs matter on the phone); gate it before a store release.
const overlayFrame = createOverlay(locationService, homeMap);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);
const resize = () => renderer.setSize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();

const sea = createSea(renderer, locationService, await homeMap);
if (import.meta.env.DEV) (window as unknown as { __sea: unknown }).__sea = { ...sea, renderer }; // for Playwright and the console

// Render at most 30 fps (battery and heat while walking).
const shipChannel = import.meta.env.DEV ? new BroadcastChannel('ship') : undefined; // preview.html draws the live ship from this
if (shipChannel) new BroadcastChannel('journey').onmessage = (e) => sea.setJourney(e.data); // preview.html sends its journey's landmarks and treasure
const FRAME = 1000 / 30;
let last = 0;
renderer.setAnimationLoop((now) => {
  if (now - last < FRAME - 1) return;
  sea.update(Math.min((now - last) / 1000, 0.1));
  last = now;
  shipChannel?.postMessage({ x: sea.ship.position.x, z: sea.ship.position.z });
  overlayFrame(`${renderer.info.render.calls} draw calls, ${renderer.info.render.triangles} tris`);
});
