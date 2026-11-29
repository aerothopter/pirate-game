import * as THREE from 'three';
import { merge, part } from './islands.ts';

// Placeholder low-poly models for the sea landmarks in routing/directions.ts LANDMARKS, keyed by their short name.
const G = THREE;
const rock = 0x7d8288, wood = 0x8b5a2b, dark = 0x4a3020;
const MODELS: Record<string, () => THREE.BufferGeometry[]> = {
  'the jagged rocks': () => [
    part(new G.ConeGeometry(3, 9, 5), rock, 0, 3, 0, 0.1, 0, 0.15),
    part(new G.ConeGeometry(2.2, 6, 5), rock, 4, 2, 2, -0.2, 1, -0.2),
    part(new G.ConeGeometry(2, 5, 4), 0x6a6f75, -3.5, 1.5, 2.5, 0.25, 2, 0.1),
  ],
  'the dolphins': () =>
    [[0, 0], [5, 3], [-4, 4]].flatMap(([x, z], i) => [
      part(new G.SphereGeometry(1, 8, 6).scale(1, 0.8, 2.6), 0x8fa3b8, x, 0.6 + i * 0.4, z, -0.4),
      part(new G.ConeGeometry(0.5, 1.4, 4), 0x7a8ea3, x, 1.8 + i * 0.4, z, -0.4),
    ]),
  'the whirlpool': () => [
    part(new G.TorusGeometry(7, 0.5, 4, 24), 0xffffff, 0, 0.2, 0, Math.PI / 2),
    part(new G.TorusGeometry(4.5, 0.45, 4, 20), 0xd6f0ff, 0, 0.15, 0, Math.PI / 2),
    part(new G.CircleGeometry(3.5, 16), 0x06305e, 0, 0.1, 0, -Math.PI / 2),
  ],
  "the eagle's nest": () => [
    part(new G.CylinderGeometry(5, 6, 2, 7), rock, 0, 0, 0),
    part(new G.CylinderGeometry(0.4, 0.8, 12, 5), 0x9a8f80, 0, 7, 0),
    part(new G.CylinderGeometry(0.15, 0.3, 4, 4), 0x9a8f80, 1.5, 9, 0, 0, 0, -0.9),
    part(new G.CylinderGeometry(0.15, 0.3, 3, 4), 0x9a8f80, -1.2, 10, 0, 0, 0, 1),
    part(new G.TorusGeometry(1.2, 0.5, 4, 8), dark, 0, 13, 0, Math.PI / 2),
  ],
  'the shipwreck': () => [
    part(new G.BoxGeometry(5, 3, 12), dark, 0, 0, 0, 0.25, 0, 0.35),
    part(new G.CylinderGeometry(0.3, 0.3, 8, 5), wood, 0.5, 4, 1, 0.4, 0, 0.5),
  ],
  'the sea arch': () => [part(new G.TorusGeometry(7, 2, 5, 10, Math.PI), rock, 0, -1, 0)],
  'the sea turtle': () => [
    part(new G.SphereGeometry(3, 8, 5).scale(1, 0.45, 1.25), 0x3f7f3a, 0, 0.3, 0),
    part(new G.SphereGeometry(0.9, 6, 4), 0x8fb37a, 0, 0.4, -4.2),
    ...[[-3, -2], [3, -2], [-2.5, 2.5], [2.5, 2.5]].map(([x, z]) => part(new G.BoxGeometry(2, 0.3, 1), 0x8fb37a, x, 0, z, 0, x * z > 0 ? 0.5 : -0.5)),
  ],
  'the barrel': () => [
    part(new G.CylinderGeometry(1.2, 1.2, 2.6, 8), wood, 0, 0.3, 0, 0.3, 0, 0.2),
    part(new G.CylinderGeometry(1.3, 1.3, 0.3, 8), dark, 0, 0.3, 0, 0.3, 0, 0.2),
  ],
  'the kelp forest': () =>
    [[0, 0], [3, 2], [-2, 3], [2, -3], [-3, -1], [5, -1]].map(([x, z], i) => part(new G.ConeGeometry(0.6, 4 + (i % 3) * 1.5, 4), 0x4f7f2a, x, 2 + (i % 3) * 0.75, z, 0.1 * (i - 2))),
  'the red buoy': () => [
    part(new G.CylinderGeometry(1.4, 1.6, 1.2, 8), 0xc0392b, 0, 0.3, 0),
    part(new G.ConeGeometry(1, 3, 8), 0xc0392b, 0, 2.4, 0),
    part(new G.CylinderGeometry(0.9, 1.1, 0.5, 8), 0xffffff, 0, 1.6, 0),
  ],
  'the sandbar': () => [part(new G.CylinderGeometry(4, 5, 1, 9).scale(3, 1, 1), 0xe8d29a, 0, -0.2, 0)],
  'the stone pillar': () => [
    part(new G.CylinderGeometry(1.8, 2.4, 14, 6), rock, 0, 6, 0),
    part(new G.CylinderGeometry(2.6, 2, 1.2, 6), 0x6a6f75, 0, 13.4, 0),
  ],
  'the giant clam': () => [
    part(new G.SphereGeometry(4, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xd98fb0, 0, 0, 0),
    part(new G.SphereGeometry(4, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xe8a6c4, 0, 0.5, 1.2, -1.0),
    part(new G.SphereGeometry(1, 8, 6), 0xffffff, 0, 1.2, 0.5),
  ],
  'the sea serpent': () => [
    ...[-6, 0, 6].map((x, i) => part(new G.TorusGeometry(2.2 - i * 0.2, 0.9, 5, 10, Math.PI), 0x2e8b57, x, 0, 0)),
    part(new G.SphereGeometry(1.6, 7, 5).scale(1.4, 1, 1), 0x2e8b57, 10, 3.5, 0),
    part(new G.ConeGeometry(0.4, 1.6, 4), 0xf4e4c1, 10.5, 5.2, 0, 0, 0, -0.4),
  ],
  'the lighthouse': () => [
    part(new G.CylinderGeometry(4, 5, 2, 7), rock, 0, 0, 0),
    part(new G.CylinderGeometry(1.6, 2.4, 12, 8), 0xffffff, 0, 7, 0),
    part(new G.CylinderGeometry(1.7, 1.7, 2, 8), 0xc0392b, 0, 5, 0),
    part(new G.CylinderGeometry(1.7, 1.7, 2, 8), 0xc0392b, 0, 9.5, 0),
    part(new G.CylinderGeometry(1.4, 1.4, 1.8, 8), 0xffe27a, 0, 13.9, 0),
    part(new G.ConeGeometry(2, 2.2, 8), 0xc0392b, 0, 15.9, 0),
  ],
  'the skull rock': () => [
    part(new G.SphereGeometry(6, 9, 7).scale(1, 0.9, 0.9), 0xd8d2c0, 0, 3, 0),
    ...[-2.2, 2.2].map((x) => part(new G.SphereGeometry(1.5, 6, 5), 0x2a2a2a, x, 4, -4.6)),
    part(new G.ConeGeometry(0.8, 1.6, 3), 0x2a2a2a, 0, 1.8, -5, Math.PI),
  ],
  'the bottle': () => [
    part(new G.CylinderGeometry(1.1, 1.1, 3.2, 8), 0x5fae8f, 0, 0.6, 0, Math.PI / 2 - 0.3),
    part(new G.CylinderGeometry(0.45, 0.6, 1.4, 6), 0x5fae8f, 0, 1.0, -2.2, Math.PI / 2 - 0.3),
    part(new G.CylinderGeometry(0.4, 0.4, 0.5, 6), wood, 0, 1.25, -3.0, Math.PI / 2 - 0.3),
    part(new G.CylinderGeometry(0.5, 0.5, 1.8, 6), 0xf4e4c1, 0, 0.6, 0, Math.PI / 2 - 0.3),
  ],
  'the anchor': () => [
    part(new G.CylinderGeometry(0.5, 0.5, 8, 6), 0x3d3d45, 0, 3, 0),
    part(new G.TorusGeometry(3, 0.5, 5, 10, Math.PI), 0x3d3d45, 0, 2, 0, 0, 0, Math.PI),
    part(new G.TorusGeometry(1, 0.35, 4, 8), 0x3d3d45, 0, 7.8, 0),
    part(new G.BoxGeometry(4, 0.6, 0.6), 0x3d3d45, 0, 6, 0),
  ],
  'the octopus': () => [
    part(new G.SphereGeometry(3, 9, 7).scale(1, 1.2, 1), 0x9b59b6, 0, 2.5, 0),
    ...[0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * Math.PI * 2;
      return part(new G.TorusGeometry(2, 0.45, 4, 8, Math.PI), 0x8e44ad, Math.cos(a) * 4.5, 0, Math.sin(a) * 4.5, 0, -a);
    }),
    ...[-1.1, 1.1].map((x) => part(new G.SphereGeometry(0.6, 6, 5), 0xffffff, x, 3, -2.7)),
  ],
  'the waterspout': () => [
    part(new G.CylinderGeometry(3, 1, 18, 10, 1, true), 0xd6f0ff, 0, 9, 0),
    part(new G.TorusGeometry(4, 0.6, 4, 16), 0xffffff, 0, 0.2, 0, Math.PI / 2),
  ],
};

export const landmarkGeometry = (name: string) => merge((MODELS[name] ?? MODELS['the stone pillar'])());
export const LANDMARK_NAMES = Object.keys(MODELS);

const radii = new Map<string, number>();
/** A landmark model's footprint radius (farthest vertex from its centre, across the water), m at full size. */
export function landmarkRadius(name: string) {
  if (!radii.has(name)) {
    const g = landmarkGeometry(name), p = g.attributes.position;
    let r = 0;
    for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
    g.dispose();
    radii.set(name, r);
  }
  return radii.get(name)!;
}
