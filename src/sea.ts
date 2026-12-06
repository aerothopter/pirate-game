import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createProps, islandGeometry, islandRadius } from './islands.ts';
import { landmarkGeometry } from './landmarks.ts';
import { toMeters } from './location/geo.ts';
import type { HomeMap } from './map/map.ts';
import { LOST_SIGNAL, type LocationService } from './location/location-service.ts';

const SKY = 0x9fd8f5;
const FOLLOW = 1.5; // s; time constant the ship glides toward the latest fix with, which also soaks up GPS jitter
const TURN_RATE = 0.8; // rad/s max (~45°/s): ships don't turn on a dime
const TURN_MIN = 2; // m; closer than this the ship holds its heading, so noise near a standing player doesn't spin it
export const GLOW_RANGE = 50; // m; the treasure's column of golden light shows within this, fading in over the last 10 m
const SNAP = 50; // m; a jump this big (teleport, GPS reacquired) moves the ship instantly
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
export function createSea(renderer: THREE.WebGLRenderer, loc: LocationService, map: HomeMap) {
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

  // Placeholder compass: a ring on the water around the ship with a triangle pointing north (-z). One draw call.
  const arrow = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-2, 10, 0, 2, 10, 0, 0, 14, 0], 3));
  const ring = new THREE.RingGeometry(9, 9.5, 48).toNonIndexed();
  ring.deleteAttribute('normal'); // mergeGeometries needs matching attributes; unlit material needs position only
  ring.deleteAttribute('uv');
  const compass = new THREE.Mesh(
    mergeGeometries([ring, arrow]).rotateX(-Math.PI / 2), // +y becomes -z, north
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide }),
  );
  compass.name = 'compass';
  compass.position.y = 0.1; // just above the water
  scene.add(compass);

  // Map y is north; three.js z is -north.
  const props = createProps(scene, ramp);
  props.set(map.islands.map((i) => ({ name: `island ${i.name ?? i.id}`, x: i.x, z: -i.y, dock: islandRadius(i.seed), build: () => islandGeometry(i) })));
  const islandCount = map.islands.length;

  // Treasure glow: a golden column of light into the sky, brightest at the water.
  const glowMaterial = new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    // Half additive, half covering: glows on the blue sea without washing out to white or cyan.
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying float vV;
      void main() { vV = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vV;
      void main() { float a = uOpacity * pow(1.0 - vV, 1.5); gl_FragColor = vec4(vec3(1.0, 0.8, 0.25) * a, a * 0.6); }`,
  });
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 120, 16, 1, true).translate(0, 60, 0), glowMaterial);
  glow.name = 'treasure glow';
  glow.visible = false;
  scene.add(glow);
  let treasure: THREE.Vector3 | undefined;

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

  // Fixes only set a target; update() glides and turns the ship toward it.
  const moveShip = (to: THREE.Vector3) => {
    const d = to.clone().sub(ship.position);
    camera.position.add(d);
    controls.target.add(d);
    ship.position.copy(to);
    water.position.set(to.x, 0, to.z);
    compass.position.set(to.x, 0.1, to.z);
  };
  let target: THREE.Vector3 | undefined;
  loc.subscribe((fix) => {
    if (fix.accuracy > LOST_SIGNAL) return; // too vague to trust: the ship holds still (design 4.5)
    const m = toMeters(map.origin, fix);
    const at = props.dock(new THREE.Vector3(m.x, 0, -m.y)); // three.js: x east, -z north
    if (!target || at.distanceTo(ship.position) > SNAP) moveShip(at);
    target = at;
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
    props,
    /** The current journey's landmark models and treasure glow, at map positions (x east, y north). */
    setJourney(j?: { landmarks: { name: string; x: number; y: number }[]; treasure: { x: number; y: number } }) {
      props.set([...props.list.slice(0, islandCount), ...(j?.landmarks ?? []).map((l) => ({ name: l.name, x: l.x, z: -l.y, dock: 0, build: () => landmarkGeometry(l.name) }))]);
      treasure = j && new THREE.Vector3(j.treasure.x, 0, -j.treasure.y);
      if (treasure) glow.position.copy(treasure);
    },
    update(dt: number) {
      t += dt;
      if (target) {
        const toward = target.clone().sub(ship.position);
        if (toward.length() > TURN_MIN) {
          const turn = Math.atan2(toward.x, toward.z) - ship.rotation.y;
          const wrapped = Math.atan2(Math.sin(turn), Math.cos(turn)); // shortest way round
          ship.rotation.y += THREE.MathUtils.clamp(wrapped, -TURN_RATE * dt, TURN_RATE * dt);
        }
        moveShip(ship.position.clone().lerp(target, 1 - Math.exp(-dt / FOLLOW)));
      }
      waterMaterial.uniforms.uTime.value = t;
      ship.children[0]?.position.setY(-1.2 + Math.sin(t * 1.4) * 0.15); // gentle bob
      ship.children[0]?.rotation.set(Math.sin(t * 1.1) * 0.03, 0, Math.sin(t * 0.9) * 0.04);
      props.update(ship.position);
      const g = treasure ? THREE.MathUtils.clamp((GLOW_RANGE - ship.position.distanceTo(treasure)) / 10, 0, 1) : 0;
      glowMaterial.uniforms.uOpacity.value = g * (0.8 + Math.sin(t * 3) * 0.2); // gentle pulse
      glow.visible = g > 0;
      controls.update();
      renderer.render(scene, camera);
    },
  };
}
