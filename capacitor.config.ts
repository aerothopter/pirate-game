import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.aerothopter.pirategame', // placeholder; set before first store upload, it cannot change after
  appName: 'Pirate Game',
  webDir: 'dist',
  // Background GPS (@capacitor-community/background-geolocation): keeps location updates flowing past 5 minutes in the background.
  android: { useLegacyBridge: true },
};

export default config;
