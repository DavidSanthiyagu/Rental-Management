import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const cfBranch = process.env.CF_PAGES_BRANCH;
const apiUrlForPagesBuild =
  cfBranch && cfBranch.toLowerCase() !== 'master'
    ? 'https://vadakai-api-staging.davidsanthiyagu.workers.dev'
    : cfBranch
    ? 'https://vadakai-api.davidsanthiyagu.workers.dev'
    : undefined;

export default defineConfig({
  ...(apiUrlForPagesBuild
    ? {
        define: {
          'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiUrlForPagesBuild),
        },
      }
    : {}),
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'வாடகை மேலாண்மை (Rental Management)',
        short_name: 'வாடகை',
        description: 'Tamil-first, offline-first rental management PWA',
        lang: 'ta',
        start_url: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f8fafc',
        theme_color: '#15803d',
        icons: [
          {
            src: '/icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
});
