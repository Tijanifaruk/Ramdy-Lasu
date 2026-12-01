import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { hubMiddleware } from './server/hub.js';

function attendanceHub() {
  return {
    name: 'lasu-attendance-hub',
    configureServer(server) {
      server.middlewares.use(hubMiddleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(hubMiddleware);
    },
  };
}

export default defineConfig({
  plugins: [
    attendanceHub(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        id: '/',
        name: 'LASU Offline Attendance',
        short_name: 'LASU Attend',
        description: 'Offline class check-in and 70% exam eligibility for Lagos State University.',
        theme_color: '#0E7A32',
        background_color: '#F3F6F1',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        categories: ['education'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
});
