// Dev-only route preview (prototype-plan.md step 5 adds compass legs and the tolerance slider).
import { loadMap } from './map/map.ts';
import { buildGraph } from './routing/graph.ts';
import { planJourney, TREASURE_CLEARANCE, type Journey, type Tier } from './routing/journey.ts';

const map = await loadMap();
const g = buildGraph(map);
const svg = document.getElementById('map')!;
const info = document.getElementById('info')!;
const pt = (n: number) => `${g.x[n]},${-g.y[n]}`; // SVG y points down; north up

const streets = map.edges.map(([a, b]) => `M${pt(a)}L${pt(b)}`).join('');
const islands = map.islands
  .map((i) => `<circle cx="${i.x}" cy="${-i.y}" r="25" fill="${i.kind === 'fill' ? '#d8c08a' : '#7bc47f'}"><title>${i.name ?? i.kind}</title></circle>`)
  .join('');
const base = `<path d="${streets}" stroke="#9aa" stroke-width="3" fill="none"/>${islands}`;
svg.innerHTML = base;
svg.setAttribute('viewBox', '-1500 -1500 3000 3000');

let last: number | undefined;
function show(tier: Tier) {
  const seed = (Math.random() * 2 ** 31) | 0;
  const j: Journey | 'uncharted' | null = planJourney(g, map.islands, { x: 0, y: 0 }, tier, seed, last);
  if (!j || j === 'uncharted') return void (info.textContent = j ?? 'No route found.');
  last = j.spot;
  const island = map.islands.find((i) => i.id === j.islandId);
  info.textContent = `${tier}: ${Math.round(j.length)} m (~${Math.round(j.length / 1.3 / 60)} min), treasure ${island ? `at island ${island.name ?? island.id}` : 'underwater'}, seed ${seed}`;
  const xs = j.path.map((n) => g.x[n]), ys = j.path.map((n) => -g.y[n]);
  const [x0, y0] = [Math.min(...xs) - 200, Math.min(...ys) - 200];
  svg.setAttribute('viewBox', `${x0} ${y0} ${Math.max(...xs) + 200 - x0} ${Math.max(...ys) + 200 - y0}`);
  const [sx, sy] = pt(j.start).split(','), [tx, ty] = pt(j.spot).split(',');
  svg.innerHTML = `${base}<polyline points="${j.path.map(pt).join(' ')}" stroke="#c0392b" stroke-width="5" fill="none" stroke-linejoin="round"/>
    <circle cx="${tx}" cy="${ty}" r="${TREASURE_CLEARANCE}" fill="#f1c40f33" stroke="#b7950b" stroke-dasharray="6 6"/>
    <circle cx="${sx}" cy="${sy}" r="12" fill="#2471a3"/>
    <text x="${tx}" y="${ty}" font-size="48" text-anchor="middle" dominant-baseline="central" fill="#b7950b" font-weight="bold">X</text>`;
}
for (const b of document.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => show(b.dataset.tier as Tier);
