import legacy from '@vitejs/plugin-legacy'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path';

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    allowedHosts: ['.ngrok-free.dev', '.ngrok-free.app'],
    proxy: {
      '/api': 'http://localhost:4000',
      '/oauth': 'http://localhost:4000',
      '/room': 'http://localhost:4000',
      '/rooms': 'http://localhost:4000',
      '/queue': 'http://localhost:4000',
      '/playback': 'http://localhost:4000',
      '/spotify': 'http://localhost:4000',
      '/vote': 'http://localhost:4000',
      '/delegation': 'http://localhost:4000',
      '/delegations': 'http://localhost:4000',
      '/playlist': {
        target: 'http://localhost:4000',
        bypass(req) {
          // Une vraie navigation navigateur (reload sur /playlist/:id) doit
          // recevoir l'app React, pas la réponse JSON de l'API — seuls les
          // appels fetch() (sans "text/html" dans Accept) doivent être proxyfiés.
          if (req.headers.accept?.includes('text/html')) {
            return '/index.html';
          }
        }
      },
      '/playlists': 'http://localhost:4000',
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
