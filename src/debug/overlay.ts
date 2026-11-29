import { distance, toLatLon } from '../location/geo.ts';
import type { LocationService } from '../location/location-service.ts';
import { DEFAULT_MOCK_POSITION, MockSource } from '../location/mock-source.ts';
import type { HomeMap } from '../map/map.ts';
import { clearLog, onLogChange, readLog } from './error-log.ts';

const css = 'position:fixed;padding:4px 8px;font:12px monospace;color:#fff;background:#000a;border-radius:4px';

/** Debug overlay: FPS, position, accuracy, speed, mock teleports, error log. Call the returned function once per rendered frame, optionally with an extra stats line. */
export function createOverlay(loc: LocationService, map: Promise<HomeMap>): (extra?: string) => void {
  const panel = document.createElement('div');
  panel.id = 'debug-overlay';
  panel.style.cssText = `${css};right:8px;bottom:44px;text-align:right`;
  const stats = document.createElement('div');
  stats.style.whiteSpace = 'pre';
  const btn = (label: string, fn: () => void) => {
    const b = Object.assign(document.createElement('button'), { textContent: label, onclick: fn });
    b.style.cssText = 'font:12px monospace;margin:2px 0 0 4px';
    return b;
  };

  const logPanel = document.createElement('div');
  logPanel.id = 'error-log';
  logPanel.style.cssText = `${css};left:8px;right:8px;top:8px;max-height:50%;overflow:auto;display:none`;
  const logText = document.createElement('pre');
  logText.style.cssText = 'margin:0;white-space:pre-wrap;user-select:text';
  const renderLog = () => {
    const log = readLog();
    errBtn.textContent = `Errors: ${log.length}`;
    logText.textContent = log.map((e) => `${e.time} ${e.message}\n${e.stack ?? ''}`).join('\n') || 'No errors.';
  };
  const errBtn = btn('', () => {
    logPanel.style.display = logPanel.style.display === 'none' ? 'block' : 'none';
  });
  logPanel.append(
    btn('Copy', () => navigator.clipboard.writeText(logText.textContent ?? '')),
    btn('Clear', clearLog),
    btn('Close', () => (logPanel.style.display = 'none')),
    logText,
  );
  onLogChange(renderLog);

  // Minimize/show toggle, remembered on this device; minimized hides everything but the toggle (including buttons main.ts adds later).
  const style = document.createElement('style');
  style.textContent = '#debug-overlay.min > :not(.toggle) { display: none }';
  document.head.append(style);
  const toggle = btn('', () => {
    const min = panel.classList.toggle('min');
    toggle.textContent = min ? 'Debug ▴' : '▾';
    try { localStorage.setItem('debugMin', min ? '1' : ''); } catch { /* private mode: just don't remember */ }
  });
  toggle.className = 'toggle';
  toggle.setAttribute('aria-label', 'Show or hide debug stats');
  let startMin = false;
  try { startMin = !!localStorage.getItem('debugMin'); } catch { /* ignore */ }
  panel.classList.toggle('min', startMin);
  toggle.textContent = startMin ? 'Debug ▴' : '▾';
  panel.append(toggle, document.createElement('br'), stats);
  const mock = loc.source;
  if (mock instanceof MockSource) {
    const jump = (x: number, y: number) => () => mock.setPosition(toLatLon(mock.pos, { x, y }));
    panel.append(btn('Home', () => mock.setPosition(DEFAULT_MOCK_POSITION)),
      btn('N100', jump(0, 100)), btn('E100', jump(100, 0)), btn('S100', jump(0, -100)), btn('W100', jump(-100, 0)));
  }
  panel.append(document.createElement('br'), errBtn);
  document.body.append(panel, logPanel);
  renderLog();

  let mapInfo = 'map loading';
  map.then(
    (m) => (mapInfo = `map ${m.nodes.length} nodes, ${m.islands.length} islands\n${m.attribution}`),
    () => (mapInfo = 'map failed'),
  );

  let speed = 0;
  let prev = loc.last;
  loc.subscribe((f) => {
    if (prev && f.time > prev.time) speed = distance(prev, f) / ((f.time - prev.time) / 1000);
    prev = f;
  });

  let frames = 0;
  let since = performance.now();
  return (extra = '') => {
    frames++;
    const now = performance.now();
    if (now - since < 500) return;
    const fps = (frames * 1000) / (now - since);
    frames = 0;
    since = now;
    const f = loc.last;
    const moving = f && Date.now() - f.time < 2000 ? speed : 0;
    stats.textContent = [
      `${fps.toFixed(0)} fps`,
      f ? `${f.lat.toFixed(6)}, ${f.lon.toFixed(6)}` : 'no fix',
      f ? `±${Math.round(f.accuracy)} m  ${moving.toFixed(1)} m/s` : '',
      extra,
      mapInfo,
    ].join('\n');
  };
}
