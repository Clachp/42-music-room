import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.musicroom.app',
  appName: 'Music Room',
  webDir: 'dist',
  // DEV ONLY — live reload from the Vite dev server. Comment this out (or revert
  // this file) before doing a real/production build, otherwise the app ships
  // pointing at your dev machine instead of bundling its own assets.
  server: {
    url: 'http://10.19.229.1:5173',
    cleartext: true
  }
};

export default config;
