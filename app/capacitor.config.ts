import type { CapacitorConfig } from '@capacitor/cli';

// Set by app/android-docker/dev-phone.sh for live-reload builds (the app's WebView
// loads the Vite dev server at this IP instead of bundling its own assets). Leave
// unset for a standalone build (app/android-docker/build-apk.sh) — no server block,
// assets are bundled from webDir as normal.
const devHostIp = process.env.DEV_HOST_IP;

const config: CapacitorConfig = {
  appId: 'com.musicroom.app',
  appName: 'Music Room',
  webDir: 'dist',
  ...(devHostIp
    ? {
        server: {
          url: `http://${devHostIp}:5173`,
          cleartext: true
        }
      }
    : {})
};

export default config;
