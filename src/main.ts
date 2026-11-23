import * as THREE from 'three';
import { createLocationService } from './location/location-service.ts';

// Empty scene only. Gameplay is not started yet; see HANDOFF.md.
export const locationService = createLocationService();
locationService.start();

// shortcut: plain readout until the step 2 debug overlay replaces it.
const coords = document.createElement('div');
coords.id = 'coords';
coords.style.cssText = 'position:fixed;right:8px;bottom:44px;padding:4px 8px;font:12px monospace;color:#fff;background:#0008;border-radius:4px';
document.body.append(coords);
locationService.subscribe((f) => (coords.textContent = `${f.lat.toFixed(6)}, ${f.lon.toFixed(6)} ±${Math.round(f.accuracy)} m`));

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

renderer.setAnimationLoop(() => renderer.render(scene, camera));
