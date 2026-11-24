// Dev-only route preview: streets, islands, a journey, its compass legs and directions, with a live tolerance slider.
import { loadMap } from './map/map.ts';
import { addLandmarks, directionsText, routeLegs } from './routing/directions.ts';
import { buildGraph } from './routing/graph.ts';
import { planJourney, TREASURE_CLEARANCE, type Journey, type Tier } from './routing/journey.ts';

const map = await loadMap();
const g = buildGraph(map);
const svg = document.getElementById('map')!;
const info = document.getElementById('info')!;
const dirs = document.getElementById('dirs')!;
const tol = document.getElementById('tol') as HTMLInputElement;
const snap = document.getElementById('snap') as HTMLInputElement;
const points = document.getElementById('points') as HTMLInputElement;
const pt = (n: number) => `${g.x[n]},${-g.y[n]}`; // SVG y points down; north up

const streets = map.edges.map(([a, b]) => `M${pt(a)}L${pt(b)}`).join('');
const islands = map.islands
  .map((i) => `<circle cx="${i.x}" cy="${-i.y}" r="25" fill="${i.kind === 'fill' ? '#d8c08a' : '#7bc47f'}"><title>${i.name ?? i.kind}</title></circle>`)
  .join('');
const base = `<path d="${streets}" stroke="#9aa" stroke-width="3" fill="none"/>${islands}`;
svg.innerHTML = base;
svg.setAttribute('viewBox', '-1500 -1500 3000 3000');

let last: number | undefined;
let current: Journey | undefined;
function show(tier: Tier) {
  const seed = (Math.random() * 2 ** 31) | 0;
  const j: Journey | 'uncharted' | null = planJourney(g, map.islands, { x: 0, y: 0 }, tier, seed, last);
  if (!j || j === 'uncharted') return void (info.textContent = j ?? 'No route found.');
  last = j.spot;
  current = j;
  const island = map.islands.find((i) => i.id === j.islandId);
  info.textContent = `${tier}: ${Math.round(j.length)} m (~${Math.round(j.length / 1.3 / 60)} min), treasure ${island ? `at island ${island.name ?? island.id}` : 'underwater'}, seed ${seed}`;
  const xs = j.path.map((n) => g.x[n]), ys = j.path.map((n) => -g.y[n]);
  const [x0, y0] = [Math.min(...xs) - 200, Math.min(...ys) - 200];
  svg.setAttribute('viewBox', `${x0} ${y0} ${Math.max(...xs) + 200 - x0} ${Math.max(...ys) + 200 - y0}`);
  draw();
}

function draw() {
  const j = current;
  document.getElementById('tolv')!.textContent = `${tol.value} m`;
  document.getElementById('snapv')!.textContent = `${snap.value} m`;
  if (!j) return;
  const pts = j.path.map((n) => ({ x: g.x[n], y: g.y[n] }));
  const junction = j.path.map((n) => g.adj[n].length >= 6); // 3+ streets meet
  const legs = addLandmarks(routeLegs(pts, Number(tol.value), junction, Number(snap.value), points.checked ? 16 : 8), j.seed);
  dirs.innerHTML = directionsText(legs).map((t) => `<li>${t}</li>`).join('');
  const legLines = legs
    .map((l, i) => {
      const [a, b] = [pts[l.from], pts[l.to]];
      return `<line x1="${a.x}" y1="${-a.y}" x2="${b.x}" y2="${-b.y}" stroke="#1a5276" stroke-width="3" stroke-dasharray="10 6"/>
        ${l.landmark ? `<text x="${pts[l.to].x + 18}" y="${-pts[l.to].y}" font-size="20" fill="#6c3483" font-weight="bold">${l.landmark[1]}</text>` : ''}
        <circle cx="${a.x}" cy="${-a.y}" r="14" fill="#1a5276"/><text x="${a.x}" y="${-a.y}" font-size="18" fill="#fff" text-anchor="middle" dominant-baseline="central">${i + 1}</text>`;
    })
    .join('');
  const [sx, sy] = pt(j.start).split(','), [tx, ty] = pt(j.spot).split(',');
  svg.innerHTML = `${base}<polyline points="${j.path.map(pt).join(' ')}" stroke="#c0392b" stroke-width="5" fill="none" stroke-linejoin="round"/>
    <circle cx="${tx}" cy="${ty}" r="${TREASURE_CLEARANCE}" fill="#f1c40f33" stroke="#b7950b" stroke-dasharray="6 6"/>
    <circle cx="${sx}" cy="${sy}" r="12" fill="#2471a3"/>${legLines}
    <text x="${tx}" y="${ty}" font-size="48" text-anchor="middle" dominant-baseline="central" fill="#b7950b" font-weight="bold">X</text>`;
}
tol.oninput = snap.oninput = points.onchange = draw;

// Drag to pan (mouse or touch).
let drag: { x: number; y: number } | undefined;
svg.addEventListener('pointerdown', (e) => {
  drag = { x: e.clientX, y: e.clientY };
  svg.setPointerCapture(e.pointerId);
});
svg.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const vb = (svg as unknown as SVGSVGElement).viewBox.baseVal;
  const k = Math.max(vb.width / svg.clientWidth, vb.height / svg.clientHeight); // viewBox units per pixel ("meet" scaling)
  vb.x -= (e.clientX - drag.x) * k;
  vb.y -= (e.clientY - drag.y) * k;
  drag = { x: e.clientX, y: e.clientY };
});
svg.addEventListener('pointerup', () => (drag = undefined));
for (const b of document.querySelectorAll<HTMLButtonElement>('button')) b.onclick = () => show(b.dataset.tier as Tier);
