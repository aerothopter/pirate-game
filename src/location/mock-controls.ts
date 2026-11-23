import type { MockSource } from './mock-source.ts';

const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

/** WASD/arrow movement and a walking-speed slider for the mock source. */
export function attachMockControls(mock: MockSource) {
  const held = new Set<string>();
  const update = () => {
    mock.dir = { x: 0, y: 0 };
    for (const k of held) {
      mock.dir.x += KEYS[k][0];
      mock.dir.y += KEYS[k][1];
    }
  };
  addEventListener('keydown', (e) => {
    if (!(e.code in KEYS) || e.target instanceof HTMLInputElement) return;
    held.add(e.code);
    update();
  });
  addEventListener('keyup', (e) => {
    held.delete(e.code);
    update();
  });
  addEventListener('blur', () => {
    held.clear();
    update();
  });

  const label = document.createElement('label');
  label.id = 'mock-speed';
  label.style.cssText = 'position:fixed;left:8px;bottom:8px;padding:4px 8px;font:12px sans-serif;color:#fff;background:#0008;border-radius:4px';
  const slider = Object.assign(document.createElement('input'), { type: 'range', min: '0.5', max: '10', step: '0.1', value: String(mock.speed) });
  slider.setAttribute('aria-label', 'Mock walking speed');
  const text = document.createElement('span');
  const show = () => (text.textContent = ` ${mock.speed.toFixed(1)} m/s (WASD)`);
  slider.addEventListener('input', () => {
    mock.speed = Number(slider.value);
    show();
  });
  show();
  label.append(slider, text);
  document.body.append(label);
}
