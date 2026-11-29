import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Island } from './map/map.ts';
import { mulberry32 } from './routing/journey.ts';

export const ISLAND_RANGE = 300; // m; islands and landmarks show within this, fading in over the last FADE meters near the horizon
const FADE = 60;
const DOCK_GAP = 5; // m; how far off an island's edge the docked ship sits

/** A coloured, positioned piece of a low-poly model. Pieces merge into one geometry, so each model is one draw call. */
export function part(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  g = g.toNonIndexed();
  g.deleteAttribute('uv');
  g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
  const c = new THREE.Color(color);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => [c.r, c.g, c.b]).flat(), 3));
  return g;
}
export function merge(parts: THREE.BufferGeometry[]) {
  const g = mergeGeometries(parts);
  g.computeVertexNormals(); // non-indexed, so this gives flat low-poly faces
  return g;
}

/** Footprint radius in meters; seeded, so the same island is always the same size. */
export const islandRadius = (seed: number) => 18 + mulberry32(seed)() * 12;

/** Procedural island from its seed: sand rim, grassy top, a tree or two (a hill for peaks). */
export function islandGeometry(island: Island) {
  const rand = mulberry32(island.seed);
  const r = 18 + rand() * 12; // same first draw as islandRadius
  const segs = 7 + Math.floor(rand() * 4);
  const h = 1.5 + rand() * 3;
  const grass = new THREE.Color().setHSL(0.27 + rand() * 0.08, 0.5, 0.42).getHex();
  const parts = [
    part(new THREE.CylinderGeometry(r * 0.95, r, 2, segs), 0xe8d29a, 0, -0.5, 0),
    part(new THREE.CylinderGeometry(r * 0.6, r * 0.8, h, segs), grass, 0, 0.5 + h / 2, 0, 0, rand() * Math.PI),
  ];
  if (island.kind === 'peak') parts.push(part(new THREE.ConeGeometry(r * 0.5, 12, segs), 0x8a8f7a, 0, h + 6.5, 0));
  for (let n = 1 + Math.floor(rand() * 2); n > 0; n--) {
    const [a, d] = [rand() * Math.PI * 2, rand() * r * 0.45];
    const [tx, tz, th] = [Math.cos(a) * d, Math.sin(a) * d, 5 + rand() * 4];
    parts.push(part(new THREE.CylinderGeometry(0.4, 0.6, th, 5), 0x8b5a2b, tx, h + th / 2, tz));
    parts.push(part(new THREE.IcosahedronGeometry(2.5, 0), 0x2f8f3a, tx, h + th + 1, tz));
  }
  return merge(parts);
}

export interface Prop {
  name: string;
  x: number;
  z: number;
  /** Footprint radius; the ship docks at its edge when > 0. */
  dock: number;
  build(): THREE.BufferGeometry;
  mesh?: THREE.Mesh;
}

/** Shows props (islands, landmarks) near the ship with a distance fade; builds meshes on approach, frees them when far. */
export function createProps(scene: THREE.Scene, ramp: THREE.Texture) {
  let props: Prop[] = [];
  const remove = (p: Prop) => {
    if (!p.mesh) return;
    scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.Material).dispose();
    p.mesh = undefined;
  };
  return {
    get list() {
      return props;
    },
    /** Replaces the props; ones kept from the old list keep their meshes. */
    set(list: Prop[]) {
      props.filter((p) => !list.includes(p)).forEach(remove);
      props = list;
    },
    /** Each frame: fade by distance from the ship. */
    update(ship: THREE.Vector3) {
      for (const p of props) {
        const d = Math.hypot(p.x - ship.x, p.z - ship.z) - p.dock;
        if (d > ISLAND_RANGE + 50) remove(p);
        else if (d < ISLAND_RANGE + 10 && !p.mesh) {
          p.mesh = new THREE.Mesh(p.build(), new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, transparent: true }));
          p.mesh.name = p.name;
          p.mesh.position.set(p.x, 0, p.z);
          scene.add(p.mesh);
        }
        if (!p.mesh) continue;
        const o = THREE.MathUtils.clamp((ISLAND_RANGE - d) / FADE, 0, 1);
        (p.mesh.material as THREE.Material).opacity = o;
        p.mesh.visible = o > 0;
      }
    },
    /** Where the ship is drawn for a player at `at`: at an island's edge if they're inside its footprint. */
    dock(at: THREE.Vector3) {
      for (const p of props) {
        const [dx, dz] = [at.x - p.x, at.z - p.z];
        const d = Math.hypot(dx, dz);
        if (!p.dock || d >= p.dock + DOCK_GAP) continue;
        const k = (p.dock + DOCK_GAP) / (d || 1);
        return new THREE.Vector3(p.x + (d ? dx : 1) * k, 0, p.z + dz * k);
      }
      return at;
    },
  };
}
