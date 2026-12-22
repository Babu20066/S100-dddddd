import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
    const isProd = mode === 'production';

    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        allowedHosts: true,
        strictPort: false,
        hmr: false,
        ws: false,
        watch: {
          ignored: ['**/dist/**']
        }
      },
      preview: {
        port: Number(process.env.PORT) || 3000,
        host: '0.0.0.0',
        allowedHosts: true,
        strictPort: false
      },
      base: process.env.VITE_BASE_PATH || './',
      plugins: [
        react(),
        tailwindcss(),
        VitePWA({
          registerType: 'autoUpdate',
          includeAssets: [
            'app-icon.png',
            'apple-touch-icon.png',
            'pwa-192x192.png',
            'pwa-512x512.png',
            'pwa-maskable-512x512.png',
            'sw-task-notifications.js'
          ],
          manifest: {
            id: '/',
            name: 'Super 100 Intelligence',
            short_name: 'Super 100',
            description: 'Next-Gen Library/Co-working Seat Management System with QR integration, Bulk Broadcasts, and Cloud Regi',
            start_url: '/',
            scope: '/',
            display: 'standalone',
            orientation: 'any',
            theme_color: '#0d9488',
            background_color: '#090d16',
            icons: [
              {
                src: '/pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any'
              },
              {
                src: '/pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any'
              },
              {
                src: '/pwa-maskable-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable'
              }
            ],
            shortcuts: [
              {
                name: 'Add Member',
                short_name: 'Add Member',
                description: 'Quickly enroll a new member (Management Only)',
                url: '/?quickAction=ADD_MEMBER',
                icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
              },
              {
                name: 'Membership Activation',
                short_name: 'Activation',
                description: 'Open Membership Activation Desk (Management Only)',
                url: '/?quickAction=MEMBERSHIP_HUB',
                icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
              },
              {
                name: 'Checking Members',
                short_name: 'Checking',
                description: 'Open Checking Members Verification (Management Only)',
                url: '/?quickAction=IDENTITY_VERIFICATION',
                icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
              }
            ]
          },
          workbox: {
            importScripts: ['/sw-task-notifications.js'],
            globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,webp,svg,woff2,json}'],
            maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
            cleanupOutdatedCaches: true,
            skipWaiting: true,
            clientsClaim: true,
            navigateFallback: 'index.html',
            runtimeCaching: [
              {
                urlPattern: /^https:\/\/script\.google\.com\/.*/i,
                handler: 'NetworkOnly'
              },
              {
                urlPattern: /^https:\/\/script\.googleusercontent\.com\/.*/i,
                handler: 'NetworkOnly'
              },
              {
                urlPattern: /\/api\/photo-proxy\?.*/i,
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 's100-student-photos-v2',
                  expiration: {
                    maxEntries: 800,
                    maxAgeSeconds: 60 * 60 * 24 * 60
                  },
                  cacheableResponse: {
                    statuses: [200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/lh3\.googleusercontent\.com\/.*/i,
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 's100-student-photos-v2',
                  expiration: {
                    maxEntries: 800,
                    maxAgeSeconds: 60 * 60 * 24 * 60
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/drive\.google\.com\/.*/i,
                handler: 'StaleWhileRevalidate',
                options: {
                  cacheName: 's100-student-photos-v2',
                  expiration: {
                    maxEntries: 800,
                    maxAgeSeconds: 60 * 60 * 24 * 60
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: {
                    maxEntries: 20,
                    maxAgeSeconds: 60 * 60 * 24 * 365
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              }
            ]
          },
          devOptions: {
            enabled: false,
            type: 'module'
          }
        })
      ],
      define: {
        'process.env.NODE_ENV': JSON.stringify(isProd ? 'production' : 'development'),
        'global': 'globalThis'
      },

      resolve: {
        dedupe: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },

      esbuild: {
        drop: isProd ? ['console', 'debugger'] : [],
        legalComments: 'none'
      },

      build: {
        outDir: 'dist',
        assetsDir: 'assets',
        emptyOutDir: true,
        target: ['es2022', 'chrome100', 'safari15', 'firefox100'],
        minify: 'esbuild',
        cssMinify: true,
        chunkSizeWarningLimit: 4000,
        cssCodeSplit: true,
        sourcemap: false,
        reportCompressedSize: false,
        modulePreload: {
          polyfill: false
        },
        rollupOptions: {
          maxParallelFileOps: 20,
          output: {
            manualChunks: (id) => {
              if (id.includes('node_modules')) {
                if (id.includes('react') || id.includes('react-dom')) {
                  return 'vendor-react';
                }
                if (id.includes('@google/genai')) {
                  return 'vendor-genai';
                }
                if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('html2pdf.js')) {
                  return 'vendor-pdf';
                }
                if (id.includes('xlsx')) {
                  return 'vendor-excel';
                }
                if (id.includes('recharts')) {
                  return 'vendor-charts';
                }
                if (id.includes('framer-motion')) {
                  return 'vendor-motion';
                }
                if (id.includes('html5-qrcode')) {
                  return 'vendor-scanner';
                }
                if (id.includes('lucide-react')) {
                  return 'vendor-icons';
                }
                if (id.includes('clsx') || id.includes('tailwind-merge')) {
                  return 'vendor-utils';
                }
              }
            }
          }
        }
      },

      optimizeDeps: {
        entries: ['index.html', '*.tsx', 'src/**/*.tsx'],
        include: [
          'react',
          'react-dom',
          'react-dom/client',
          'react/jsx-runtime',
          'react/jsx-dev-runtime',
          'lucide-react',
          'framer-motion',
          'recharts',
          'd3',
          'html2canvas',
          'html5-qrcode',
          'jspdf',
          'qrcode',
          'xlsx',
          'clsx',
          'tailwind-merge'
        ],
        holdUntilCrawlEnd: true
      }
    };
});
