import type { HomeMap } from '../map/map.ts';

export interface Graph {
  x: Float64Array;
  y: Float64Array;
  /** adj[n] = [neighbour, edge length m, neighbour, length, ...] */
  adj: number[][];
}

export function buildGraph(map: Pick<HomeMap, 'nodes' | 'edges'>): Graph {
  const n = map.nodes.length;
  const g: Graph = { x: new Float64Array(n), y: new Float64Array(n), adj: Array.from({ length: n }, () => []) };
  map.nodes.forEach(([x, y], i) => ((g.x[i] = x), (g.y[i] = y)));
  for (const [a, b] of map.edges) {
    const d = Math.hypot(g.x[a] - g.x[b], g.y[a] - g.y[b]);
    g.adj[a].push(b, d);
    g.adj[b].push(a, d);
  }
  return g;
}

export const dist = (g: Graph, a: number, b: number) => Math.hypot(g.x[a] - g.x[b], g.y[a] - g.y[b]);

/** Nearest node to (x, y) and its distance. */
export function nearestNode(g: Graph, x: number, y: number) {
  let node = -1, d = Infinity;
  for (let i = 0; i < g.x.length; i++) {
    const di = Math.hypot(g.x[i] - x, g.y[i] - y);
    if (di < d) (node = i), (d = di);
  }
  return { node, d };
}

/** A* shortest path from a to b (node list, a first), or null if unreachable. */
export function astar(g: Graph, a: number, b: number): number[] | null {
  const cost = new Map<number, number>([[a, 0]]);
  const prev = new Map<number, number>();
  // Binary min-heap of [f, node].
  const heap: [number, number][] = [[dist(g, a, b), a]];
  const push = (item: [number, number]) => {
    let i = heap.push(item) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  const done = new Set<number>();
  while (heap.length) {
    const [, n] = pop();
    if (n === b) {
      const path = [b];
      while (path[0] !== a) path.unshift(prev.get(path[0])!);
      return path;
    }
    if (done.has(n)) continue;
    done.add(n);
    const c = cost.get(n)!;
    const adj = g.adj[n];
    for (let k = 0; k < adj.length; k += 2) {
      const m = adj[k], nc = c + adj[k + 1];
      if (nc < (cost.get(m) ?? Infinity)) {
        cost.set(m, nc);
        prev.set(m, n);
        push([nc + dist(g, m, b), m]);
      }
    }
  }
  return null;
}

export function pathLength(g: Graph, path: number[]) {
  let d = 0;
  for (let i = 1; i < path.length; i++) d += dist(g, path[i - 1], path[i]);
  return d;
}
