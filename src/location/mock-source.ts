import { toLatLon, toMeters, type LatLon } from './geo.ts';
import type { Fix, LocationSource } from './location-service.ts';

export const DEFAULT_MOCK_POSITION: LatLon = { lat: 32.7678, lon: -117.093 };

/** Desk-play and test source. Moves by held direction keys, or along a scripted path, at `speed` m/s. */
export class MockSource implements LocationSource {
  pos: LatLon;
  speed = 1.3; // m/s, normal walking pace
  accuracy = 5;
  /** Unit direction from held keys; x east, y north. */
  dir = { x: 0, y: 0 };
  private path: LatLon[] = [];
  private onFix?: (fix: Fix) => void;
  private timer?: ReturnType<typeof setInterval>;

  constructor(start: LatLon = DEFAULT_MOCK_POSITION) {
    this.pos = start;
  }

  start(onFix: (fix: Fix) => void) {
    this.onFix = onFix;
    let last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now();
      this.tick((now - last) / 1000);
      last = now;
    }, 100);
    this.emit();
  }

  stop() {
    clearInterval(this.timer);
    this.onFix = undefined;
  }

  setPosition(p: LatLon) {
    this.pos = p;
    this.path = [];
    this.emit();
  }

  /** Walk through the points in order at `speed`. Keys are ignored until the path ends. */
  walk(points: LatLon[]) {
    this.path = [...points];
  }

  tick(dt: number) {
    let step = this.speed * dt;
    if (this.path.length) {
      while (step > 0 && this.path.length) {
        const to = toMeters(this.pos, this.path[0]);
        const d = Math.hypot(to.x, to.y);
        if (d <= step) {
          this.pos = this.path.shift()!;
          step -= d;
        } else {
          this.pos = toLatLon(this.pos, { x: (to.x / d) * step, y: (to.y / d) * step });
          step = 0;
        }
      }
    } else if (this.dir.x || this.dir.y) {
      const len = Math.hypot(this.dir.x, this.dir.y);
      this.pos = toLatLon(this.pos, { x: (this.dir.x / len) * step, y: (this.dir.y / len) * step });
    } else return;
    this.emit();
  }

  private emit() {
    this.onFix?.({ ...this.pos, accuracy: this.accuracy, time: Date.now() });
  }
}
