import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Island } from './map/map.ts';
import { mulberry32 } from './routing/journey.ts';

export const ISLAND_RANGE = 300; // m; islands and landmarks show within this, fading in over the last FADE meters near the horizon
const FADE = 60;
const DOCK_GAP = 5; // m; how far off an island's edge the docked ship sits

/** A coloured, positioned piece of a low-poly model. Pieces merge into one geometry, so each model is one draw call. */
export function part(g: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  g = g.index ? g.toNonIndexed() : g; // polyhedra come non-indexed already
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

/** Wobbles a cylinder's outline by angle, so islands aren't perfect polygons. Seeded phases; same wobble top and bottom. */
function wobble(g: THREE.BufferGeometry, rand: () => number, amount: number) {
  const [p1, p2] = [rand() * 6.28, rand() * 6.28];
  const pos = g.attributes.position;
  for (let v = 0; v < pos.count; v++) {
    const a = Math.atan2(pos.getZ(v), pos.getX(v));
    const k = 1 + amount * (0.6 * Math.sin(2 * a + p1) + 0.4 * Math.sin(3 * a + p2));
    pos.setXYZ(v, pos.getX(v) * k, pos.getY(v), pos.getZ(v) * k);
  }
  return g;
}

/** A leaning palm: trunk segments bending one way, a crown of drooping fronds and a few coconuts. */
function palm(rand: () => number, x: number, y: number, z: number) {
  const parts: THREE.BufferGeometry[] = [];
  const lean = rand() * Math.PI * 2, h = 6 + rand() * 4, bend = 0.12 + rand() * 0.1;
  let [px, py, pz] = [x, y, z];
  for (let s = 0; s < 4; s++) {
    const tilt = bend * (s + 1);
    parts.push(part(new THREE.CylinderGeometry(0.32 - s * 0.04, 0.4 - s * 0.04, h / 4 + 0.2, 5), s % 2 ? 0x9a6a3a : 0x8b5a2b)
      .rotateZ(-tilt).rotateY(-lean).translate(px + (Math.cos(lean) * Math.sin(tilt) * h) / 8, py + (Math.cos(tilt) * h) / 8, pz + (Math.sin(lean) * Math.sin(tilt) * h) / 8));
    [px, py, pz] = [px + (Math.cos(lean) * Math.sin(tilt) * h) / 4, py + (Math.cos(tilt) * h) / 4, pz + (Math.sin(lean) * Math.sin(tilt) * h) / 4];
  }
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2 + rand();
    parts.push(part(new THREE.ConeGeometry(0.7, 4, 3).scale(1, 1, 0.25).translate(0, 2, 0), f % 2 ? 0x2f8f3a : 0x3fa34a, 0, 0, 0, 0, 0, -1.9 - rand() * 0.3)
      .rotateY(a).translate(px, py, pz));
  }
  for (let c = 0; c < 3; c++) parts.push(part(new THREE.IcosahedronGeometry(0.35, 0), 0x6b4a2a, px + Math.cos(c * 2.1) * 0.5, py - 0.4, pz + Math.sin(c * 2.1) * 0.5));
  return parts;
}

/** Procedural island from its seed: wobbly sand beach, grassy top, palms, rocks, sometimes a hut (a hill for peaks). */
export function islandGeometry(island: Pick<Island, 'seed' | 'kind'>) {
  const rand = mulberry32(island.seed);
  const r = 18 + rand() * 12; // same first draw as islandRadius
  const segs = 14 + Math.floor(rand() * 6);
  const h = 1.5 + rand() * 3;
  const grass = new THREE.Color().setHSL(0.25 + rand() * 0.1, 0.55, 0.42).getHex();
  const top = rand() * 0.3; // grass sits off-centre
  const [gx, gz] = [Math.cos(top * 20) * r * top, Math.sin(top * 20) * r * top];
  const parts = [
    part(wobble(new THREE.CylinderGeometry(r * 0.95, r, 2, segs), rand, 0.15), 0xf0dca0, 0, -0.5, 0),
    part(wobble(new THREE.CylinderGeometry(r * 0.55, r * 0.75, h, segs), rand, 0.2), grass, gx, 0.5 + h / 2, gz),
  ];
  if (island.kind === 'peak') parts.push(part(new THREE.ConeGeometry(r * 0.45, 12, 7), 0x8a8f7a, gx, h + 6.5, gz));
  for (let n = 2 + Math.floor(rand() * 3); n > 0; n--) {
    const [a, d] = [rand() * Math.PI * 2, rand() * r * 0.5];
    parts.push(...palm(rand, gx + Math.cos(a) * d, h + 0.5, gz + Math.sin(a) * d));
  }
  for (let n = 2 + Math.floor(rand() * 4); n > 0; n--) {
    const [a, s] = [rand() * Math.PI * 2, 0.8 + rand() * 1.8];
    parts.push(part(new THREE.DodecahedronGeometry(s, 0), rand() < 0.5 ? 0x7d8288 : 0x9a9a90, Math.cos(a) * r * 0.97, 0.2, Math.sin(a) * r * 0.97, rand(), rand(), rand()));
  }
  if (rand() < 0.4) {
    const a = rand() * Math.PI * 2, d = r * 0.3;
    const [hx, hz] = [gx + Math.cos(a) * d, gz + Math.sin(a) * d];
    parts.push(part(new THREE.BoxGeometry(3, 2.2, 3), 0xc9a06a, hx, h + 1.6, hz, 0, a));
    parts.push(part(new THREE.ConeGeometry(2.8, 2.2, 4), 0xd8b45a, hx, h + 3.8, hz, 0, a + Math.PI / 4));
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
