import { installErrorLog } from './debug/error-log.ts';
import * as THREE from 'three';
import { createLocationService } from './location/location-service.ts';
import { createOverlay } from './debug/overlay.ts';
import { loadMap } from './map/map.ts';

installErrorLog();

// Empty scene only. Gameplay is not started yet; see HANDOFF.md.
export const locationService = createLocationService();
locationService.start();
export const homeMap = loadMap();

// shortcut: overlay ships in every build during the prototype (crash logs matter on the phone); gate it before a store release.
const overlayFrame = createOverlay(locationService, homeMap);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);

function resize() {
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

renderer.setAnimationLoop(() => {
  renderer.render(scene, camera);
  overlayFrame();
});
