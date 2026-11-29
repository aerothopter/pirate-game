import { Capacitor, registerPlugin } from '@capacitor/core';
import type { BackgroundGeolocationPlugin } from '@capacitor-community/background-geolocation';
import { MockSource } from './mock-source.ts';
import { attachMockControls } from './mock-controls.ts';

export const WEAK_SIGNAL = 30; // m reported accuracy; above this the HUD flags a weak signal
export const LOST_SIGNAL = 50; // m; above this the game pauses: the ship holds and digging is off

export interface Fix {
  lat: number;
  lon: number;
  /** Reported horizontal accuracy, meters. */
  accuracy: number;
  /** ms since epoch. */
  time: number;
}

export interface LocationSource {
  start(onFix: (fix: Fix) => void, onError: (err: unknown) => void): void;
  stop(): void;
}

const toFix = (p: { coords: { latitude: number; longitude: number; accuracy: number }; timestamp: number }): Fix => ({
  lat: p.coords.latitude,
  lon: p.coords.longitude,
  accuracy: p.coords.accuracy,
  time: p.timestamp,
});

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');

/**
 * Real GPS on Android/iOS, kept running with the app in the background or the screen off (design 4.5).
 * On Android that takes a foreground service, which shows a persistent notification while the watcher runs.
 */
export class DeviceSource implements LocationSource {
  private id?: Promise<string>;
  start(onFix: (fix: Fix) => void, onError: (err: unknown) => void) {
    this.id = BackgroundGeolocation.addWatcher(
      { backgroundTitle: 'Pirate Game is following your walk', backgroundMessage: 'Your ship keeps sailing while the screen is off.', requestPermissions: true, stale: false },
      (p, err) => (p ? onFix({ lat: p.latitude, lon: p.longitude, accuracy: p.accuracy, time: p.time ?? Date.now() }) : onError(err)),
    );
    this.id.catch(onError);
  }
  stop() {
    this.id?.then((id) => BackgroundGeolocation.removeWatcher({ id }));
  }
}

/** Browser geolocation, for dev in Chrome (DevTools Sensors can override it). */
export class BrowserSource implements LocationSource {
  private id?: number;
  start(onFix: (fix: Fix) => void, onError: (err: unknown) => void) {
    this.id = navigator.geolocation.watchPosition((p) => onFix(toFix(p)), onError, { enableHighAccuracy: true });
  }
  stop() {
    if (this.id !== undefined) navigator.geolocation.clearWatch(this.id);
  }
}

/** The only way game code gets the player's position (CLAUDE.md rule 1). */
export class LocationService {
  last?: Fix;
  private listeners = new Set<(fix: Fix) => void>();

  readonly source: LocationSource;
  constructor(source: LocationSource) {
    this.source = source;
  }

  start() {
    this.source.start(
      (fix) => {
        this.last = fix;
        for (const l of this.listeners) l(fix);
      },
      (err) => console.error('location error', err),
    );
  }

  stop() {
    this.source.stop();
  }

  /** Calls `fn` on every new fix (and right away if there is one). Returns an unsubscribe function. */
  subscribe(fn: (fix: Fix) => void) {
    this.listeners.add(fn);
    if (this.last) fn(this.last);
    return () => this.listeners.delete(fn);
  }
}

/**
 * Picks the source: native app → device GPS; `?gps` → browser geolocation;
 * other dev builds → mock (WASD); other web builds → browser.
 */
export function createLocationService(): LocationService {
  if (Capacitor.isNativePlatform()) return new LocationService(new DeviceSource());
  const gps = new URLSearchParams(location.search).has('gps');
  if (gps || !import.meta.env.DEV) return new LocationService(new BrowserSource());
  const mock = new MockSource();
  attachMockControls(mock);
  // Lets Playwright and the console drive the mock: __mock.walk([...]), __mock.setPosition({...}).
  (window as unknown as { __mock: MockSource }).__mock = mock;
  return new LocationService(mock);
}
