// Live web updates: the phone app swaps in the newest web bundle published from main, without a reinstall.
// .github/workflows/live-update.yml builds the bundle and puts bundle.zip and latest.json on GitHub Pages.
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';

const LATEST_URL = 'https://aerothopter.github.io/pirate-game/latest.json';
/** Set by the workflow ("<run number>-<commit>"); "dev" for local builds. */
export const BUNDLE_VERSION: string = import.meta.env.VITE_BUNDLE_VERSION ?? 'dev';

async function check() {
  // The query string skips the Pages CDN cache (10 min), so a fresh push shows up right away.
  const latest: { version: string; url: string; native: string } = await (await fetch(`${LATEST_URL}?${Date.now()}`)).json();
  // Tried means it was set once; if we are still on another version, it crashed and was rolled back, so don't loop on it.
  if (latest.version === BUNDLE_VERSION || localStorage.getItem('liveUpdateTried') === latest.version) return;
  // A bundle built for other native code (new plugin etc.) could crash; wait for the matching APK instead.
  if (latest.native !== (await CapacitorUpdater.getBuiltinVersion()).version) return;
  const bundle = await CapacitorUpdater.download({ url: new URL(latest.url, LATEST_URL).href, version: latest.version });
  localStorage.setItem('liveUpdateTried', latest.version);
  await CapacitorUpdater.set(bundle); // reloads the app; journey and purse are saved in Preferences
}

if (Capacitor.isNativePlatform()) {
  // Tells the updater this bundle started; a bundle that never gets here is rolled back to the last good one.
  void CapacitorUpdater.notifyAppReady();
  let busy: Promise<void> | undefined; // one check at a time, even if the app resumes mid-download
  const run = () => (busy ??= check().catch((e) => console.warn('Live update check failed', e)).finally(() => (busy = undefined))); // offline is fine, try again on next resume
  void run();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void run());
}
