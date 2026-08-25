import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path';

// The app is deployed as a static bundle under mydomain.com/music-room/, behind
// an nginx alias (see CONFIG_VPS.md), while the backend API lives under
// mydomain.com/api/music-room/. Locally both are served from the root so the
// existing dev proxy setup below keeps working unchanged.
const BASE_PATH = '/music-room/';

// Helper for proxy routes that may overlap with client-side SPA navigation routes
const htmlBypassProxy = (target: string) => ({
  target,
  bypass(req: import('http').IncomingMessage) {
    // Une vraie navigation navigateur (reload sur /room/:roomId, /playlist/:id, etc.)
    // doit recevoir l'app React (index.html), pas la réponse JSON de l'API.
    // Seuls les appels fetch() / API (sans "text/html" dans Accept) doivent être proxyfiés.
    if (req.headers.accept?.includes('text/html')) {
      return '/index.html';
    }
  }
});

// https://vitejs.dev/config/
export default defineConfig(({ command }) => ({
  base: command === 'build' ? BASE_PATH : '/',
  server: {
    allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app'],
    proxy: {
      '/api': 'http://localhost:4000',
      '/oauth': 'http://localhost:4000',
      '/room': htmlBypassProxy('http://localhost:4000'),
      '/rooms': htmlBypassProxy('http://localhost:4000'),
      '/queue': 'http://localhost:4000',
      '/playback': 'http://localhost:4000',
      '/spotify': 'http://127.0.0.1:4000',
      '/vote': 'http://localhost:4000',
      '/delegation': htmlBypassProxy('http://localhost:4000'),
      '/delegations': htmlBypassProxy('http://localhost:4000'),
      '/playlist': htmlBypassProxy('http://localhost:4000'),
      '/playlists': htmlBypassProxy('http://localhost:4000'),
    },
  },
  resolve: {
    dedupe: ['zod'],
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@context': path.resolve(__dirname, './src/context'),
      '@pages': path.resolve(__dirname, './src/pages'),
      '@services': path.resolve(__dirname, './src/services'),
      '@components': path.resolve(__dirname, './src/shared/components'),
      '@theme': path.resolve(__dirname, './src/theme'),
      '@dto': path.resolve(__dirname, './src/shared/dto'),
      '@shared': path.resolve(__dirname, '../serv/backend/shared'),
    },
  },
  plugins: [
    react(),
    legacy(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.png', 'apple-touch-icon.png', 'vinyle-icon.svg'],
      manifest: {
        id: BASE_PATH,
        name: 'Music Room',
        short_name: 'Music Room',
        description: 'Vote on and control the music playing in your room, together.',
        start_url: BASE_PATH,
        scope: BASE_PATH,
        display: 'standalone',
        theme_color: '#ffffff',
        background_color: '#ffffff',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Never let the API (auth, rooms, votes, playback...) be served from
        // the precache/runtime cache: this is a live, collaborative app.
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ]
}))
