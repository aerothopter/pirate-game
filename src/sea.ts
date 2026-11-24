import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toMeters, type LatLon } from './location/geo.ts';
import type { LocationService } from './location/location-service.ts';

const SKY = 0x9fd8f5;
const HEADING_STEP = 3; // m moved before the ship turns to face the new direction
const WATER_SIZE = 600; // m; the plane follows the ship, the pattern stays put in world space

// Toon water: flat blues with Wind Waker-style white wave lines, drawn in world space so moving past it reads as motion.
const waterMaterial = new THREE.ShaderMaterial({
  uniforms: { uTime: { value: 0 }, uFog: { value: new THREE.Color(SKY) } },
  vertexShader: /* glsl */ `
    varying vec2 vW;
    varying float vDist;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vW = w.xz;
      vec4 mv = viewMatrix * w;
      vDist = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uFog;
    varying vec2 vW;
    varying float vDist;
    void main() {
      vec2 p = vW * 0.3;
      float w = sin(p.x * 1.7 + sin(p.y * 1.3 + uTime * 0.5) * 1.6) * sin(p.y * 1.5 + sin(p.x * 1.1 - uTime * 0.4) * 1.6);
      vec3 col = mix(vec3(0.05, 0.36, 0.72), vec3(0.12, 0.52, 0.88), step(0.15, w));
      col = mix(col, vec3(0.95), (1.0 - smoothstep(0.02, 0.045, abs(w - 0.62))) * (1.0 - smoothstep(40.0, 160.0, vDist))); // fade lines before they alias
      gl_FragColor = vec4(mix(col, uFog, smoothstep(80.0, 250.0, vDist)), 1.0);
    }`,
});

/** The sea view: water, the player's ship at their position, orbit camera. Call update(seconds) each frame. */
export function createSea(renderer: THREE.WebGLRenderer, loc: LocationService, origin: LatLon) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a6ea5, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.position.set(30, 50, 20);
  scene.add(sun);

  const water = new THREE.Mesh(new THREE.PlaneGeometry(WATER_SIZE, WATER_SIZE), waterMaterial);
  water.name = 'water';
  water.rotation.x = -Math.PI / 2;
  scene.add(water);

  const ship = new THREE.Group();
  ship.name = 'ship';
  scene.add(ship);
  // Three-step toon ramp for the ship's lighting.
  const ramp = new THREE.DataTexture(new Uint8Array([90, 170, 255]), 3, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/ship-pirate-medium.glb`).then((gltf) => {
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const m = o.material as THREE.MeshStandardMaterial;
        o.material = new THREE.MeshToonMaterial({ map: m.map, color: m.color, gradientMap: ramp });
      }
    });
    gltf.scene.position.y = -1.2; // sit the hull in the water
    ship.add(gltf.scene);
    ship.userData.loaded = true;
  });

  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 600);
  camera.position.set(0, 14, 42);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minDistance = 20;
  controls.maxDistance = 90;
  controls.minPolarAngle = 0.35;
  controls.maxPolarAngle = 1.3; // never below the horizon
  controls.target.set(0, 4, 0);

  // Ship goes where the player is; it turns to face the way they walk once they've moved a few meters.
  let lastTurn: THREE.Vector3 | undefined;
  loc.subscribe((fix) => {
    const m = toMeters(origin, fix);
    const at = new THREE.Vector3(m.x, 0, -m.y); // three.js: x east, -z north
    camera.position.add(at.clone().sub(ship.position));
    controls.target.add(at.clone().sub(ship.position));
    ship.position.copy(at);
    water.position.set(at.x, 0, at.z);
    if (!lastTurn) lastTurn = at.clone();
    else if (at.distanceTo(lastTurn) >= HEADING_STEP) {
      ship.rotation.y = Math.atan2(at.x - lastTurn.x, at.z - lastTurn.z);
      lastTurn = at.clone();
    }
  });

  const resize = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  let t = 0;
  return {
    scene,
    camera,
    ship,
    update(dt: number) {
      t += dt;
      waterMaterial.uniforms.uTime.value = t;
      ship.children[0]?.position.setY(-1.2 + Math.sin(t * 1.4) * 0.15); // gentle bob
      ship.children[0]?.rotation.set(Math.sin(t * 1.1) * 0.03, 0, Math.sin(t * 0.9) * 0.04);
      controls.update();
      renderer.render(scene, camera);
    },
  };
}
