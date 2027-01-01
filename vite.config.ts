
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  const hmrDisabled = process.env.DISABLE_HMR === 'true';

  return {
    base: '/Make-Brilliant/',

    plugins: [
      react(),
      tailwindcss(),

      ...(hmrDisabled
        ? [
            {
              name: 'pwa-no-hmr-dev-sw-bridge',
              apply: 'serve' as const,
              load(id: string) {
                if (
                  id === '\0/@vite-plugin-pwa/pwa-entry-point-loaded' ||
                  id === '/@vite-plugin-pwa/pwa-entry-point-loaded'
                ) {
                  return 'export default function registerDevSW() {}\n';
                }
                return undefined;
              },
            },
          ]
        : []),

      VitePWA({
        registerType: 'autoUpdate',

        includeAssets: [
          'icon.svg',
          'favicon-32x32.png',
          'apple-touch-icon.png',
        ],

        manifest: {
          id: '/Make-Brilliant/',
          name: 'Make a Brilliant',
          short_name: 'Brilliant !!',
          lang: 'ar',
          description:
            'تدرب على ألغاز التضحيات والنقلات العبقرية في الشطرنج مع تحليل محركات الشطرنج العالمية ولوحة إحصائيات متكاملة.',
          theme_color: '#0B0F17',
          background_color: '#0B0F17',
          display: 'standalone',
          start_url: '/Make-Brilliant/',
          scope: '/Make-Brilliant/',

          icons: [
            {
              src: '/Make-Brilliant/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/Make-Brilliant/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/Make-Brilliant/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },

        workbox: {
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          globIgnores: ['screenshots/**', 'engine/**'],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],

          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },

        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),

      // Preserve unbundled assets used by the application.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',

        closeBundle(error?: Error): void {
          if (error) {
            return;
          }

          const distDir = path.resolve(projectRoot, 'dist');
          const srcAssets = path.resolve(projectRoot, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');

          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {
              recursive: true,
              force: true,
            });
          }
        },
      },
    ],

    resolve: {
      alias: {
        '@': projectRoot,
      },
    },

    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR.
      hmr: process.env.DISABLE_HMR !== 'true',

      // Disable file watching during AI Studio agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
