import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aerothopter.pirategame', // placeholder; set before first store upload, it cannot change after
  appName: 'Pirate Game',
  webDir: 'dist',
  // Background GPS (@capacitor-community/background-geolocation): keeps location updates flowing past 5 minutes in the background.
  android: { useLegacyBridge: true },
  // Live web updates (src/live-update.ts): manual mode against our own GitHub Pages files, nothing sent to Capgo's servers.
  plugins: { CapacitorUpdater: { autoUpdate: false, statsUrl: '' } },
};

export default config;
