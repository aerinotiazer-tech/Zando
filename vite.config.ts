import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * Dev-only middleware so `fetch('/api/gemini')` in Vite dev preview invokes
 * the exact Cloudflare Pages Function at `functions/api/gemini.js`.
 * Never included in the static `dist/` production build.
 */
function cloudflareDevFunctionsPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'zando-cloudflare-dev-functions',
    configureServer(server) {
      server.middlewares.use(
        '/api/gemini',
        async (req: IncomingMessage, res: ServerResponse) => {
          try {
            const chunks: Buffer[] = [];
            for await (const chunk of req) {
              chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
            }
            const rawBody = Buffer.concat(chunks);
            const method = (req.method || 'GET').toUpperCase();

            const mod = await import('./functions/api/gemini.js');

            if (method === 'OPTIONS') {
              const out = await mod.onRequestOptions();
              res.statusCode = out.status;
              out.headers.forEach((v: string, k: string) => res.setHeader(k, v));
              res.end();
              return;
            }

            if (method !== 'POST') {
              res.statusCode = 405;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'Method Not Allowed' }));
              return;
            }

            const webReq = new Request('http://localhost/api/gemini', {
              method: 'POST',
              headers: {
                'Content-Type':
                  (req.headers['content-type'] as string) || 'application/json',
              },
              body: rawBody,
            });

            const out: Response = await mod.onRequestPost({
              request: webReq,
              env: {
                GEMINI_API_KEY:
                  env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '',
                GROQ_API_KEY: env.GROQ_API_KEY || process.env.GROQ_API_KEY || '',
              },
            });

            res.statusCode = out.status;
            out.headers.forEach((v: string, k: string) => res.setHeader(k, v));
            const text = await out.text();
            res.end(text);
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(
              JSON.stringify({
                error:
                  err instanceof Error
                    ? err.message
                    : 'Erreur interne du service IA.',
              })
            );
          }
        }
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      tailwindcss(),
      cloudflareDevFunctionsPlugin(env),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'icon.svg',
          'images/zando-icon.jpg',
        ],
        manifest: {
          id: '/',
          name: 'Zando — Cahier de boutique vocal',
          short_name: 'Zando',
          description:
            'Tenez votre boutique en une phrase : produits, ventes, crédits clients, dépenses et stock en FCFA. Français, haoussa et zarma.',
          start_url: '/app',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#faf8f5',
          theme_color: '#171614',
          lang: 'fr',
          categories: ['business', 'finance', 'productivity'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff2}'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'google-fonts-stylesheets',
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-webfonts',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      rolldownOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (id.includes('@supabase')) return 'vendor-supabase';
              if (id.includes('motion')) return 'vendor-motion';
              if (id.includes('react-router')) return 'vendor-router';
              if (id.includes('lucide-react')) return 'vendor-icons';
            }
          },
        },
      },
    },
  };
});
