import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path';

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
export default defineConfig({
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
    legacy()
  ]
})
