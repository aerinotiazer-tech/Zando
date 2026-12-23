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
  const handleApiRoute = (
    routePath: string,
    loader: () => Promise<{
      onRequestOptions: (ctx: { request: Request; env: Record<string, string> }) => Promise<Response>;
      onRequestPost: (ctx: { request: Request; env: Record<string, string> }) => Promise<Response>;
      onRequestDelete?: (ctx: { request: Request; env: Record<string, string> }) => Promise<Response>;
    }>
  ) => async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const chunks: Buffer[] = [];
      let receivedBytes = 0;
      const maxBytes = 9 * 1024 * 1024;
      for await (const chunk of req) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        receivedBytes += buf.length;
        if (receivedBytes > maxBytes) {
          res.statusCode = 413;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              error: 'Message ou enregistrement audio trop volumineux.',
            })
          );
          return;
        }
        chunks.push(buf);
      }
      const rawBody = Buffer.concat(chunks);
      const method = (req.method || 'GET').toUpperCase();

      const mod = await loader();
      const headers = new Headers();
      if (typeof req.headers['content-type'] === 'string') {
        headers.set('Content-Type', req.headers['content-type']);
      }
      if (typeof req.headers['authorization'] === 'string') {
        headers.set('Authorization', req.headers['authorization']);
      }
      if (typeof req.headers['origin'] === 'string') {
        headers.set('Origin', req.headers['origin']);
      }
      const remoteIp =
        (typeof req.headers['x-forwarded-for'] === 'string' &&
          req.headers['x-forwarded-for']) ||
        req.socket?.remoteAddress ||
        '127.0.0.1';
      headers.set('X-Forwarded-For', remoteIp);

      const workerEnv = {
        GEMINI_API_KEY: env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '',
        GROQ_API_KEY: env.GROQ_API_KEY || process.env.GROQ_API_KEY || '',
        SUPABASE_URL:
          env.SUPABASE_URL ||
          env.VITE_SUPABASE_URL ||
          process.env.SUPABASE_URL ||
          '',
        SUPABASE_ANON_KEY:
          env.SUPABASE_ANON_KEY ||
          env.VITE_SUPABASE_ANON_KEY ||
          process.env.SUPABASE_ANON_KEY ||
          '',
        SUPABASE_SERVICE_ROLE_KEY:
          env.SUPABASE_SERVICE_ROLE_KEY ||
          process.env.SUPABASE_SERVICE_ROLE_KEY ||
          '',
        APP_ORIGIN: env.APP_ORIGIN || process.env.APP_ORIGIN || '',
        AIRTEL_MONEY_NUMBER:
          env.AIRTEL_MONEY_NUMBER ||
          env.VITE_AIRTEL_MONEY_NUMBER ||
          process.env.AIRTEL_MONEY_NUMBER ||
          '',
        SUPPORT_WHATSAPP_NUMBER:
          env.SUPPORT_WHATSAPP_NUMBER ||
          process.env.SUPPORT_WHATSAPP_NUMBER ||
          '',
        FREE_LIMIT_EFFECTIVE_AT:
          env.FREE_LIMIT_EFFECTIVE_AT ||
          process.env.FREE_LIMIT_EFFECTIVE_AT ||
          '',
      };

      if (method === 'OPTIONS') {
        const webReq = new Request(`http://localhost:3000${routePath}`, {
          method: 'OPTIONS',
          headers,
        });
        const out = await mod.onRequestOptions({
          request: webReq,
          env: workerEnv,
        });
        res.statusCode = out.status;
        out.headers.forEach((v: string, k: string) => res.setHeader(k, v));
        res.end();
        return;
      }

      if (method !== 'POST' && !(method === 'DELETE' && mod.onRequestDelete)) {
        res.statusCode = 405;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: 'Méthode non autorisée.' }));
        return;
      }

      const webReq = new Request(`http://localhost:3000${routePath}`, {
        method,
        headers,
        body: rawBody.length > 0 ? rawBody : undefined,
      });

      const out: Response =
        method === 'DELETE' && mod.onRequestDelete
          ? await mod.onRequestDelete({ request: webReq, env: workerEnv })
          : await mod.onRequestPost({ request: webReq, env: workerEnv });

      res.statusCode = out.status;
      out.headers.forEach((v: string, k: string) => res.setHeader(k, v));
      const text = await out.text();
      res.end(text);
    } catch {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error:
            "Impossible de joindre l'assistant pour le moment. Vérifiez votre connexion et réessayez.",
        })
      );
    }
  };

  return {
    name: 'zando-cloudflare-dev-functions',
    configureServer(server) {
      server.middlewares.use(
        '/api/gemini',
        handleApiRoute('/api/gemini', () => import('./functions/api/gemini.js'))
      );
      server.middlewares.use(
        '/api/referral',
        handleApiRoute('/api/referral', () => import('./functions/api/referral.js'))
      );
      server.middlewares.use(
        '/api/account',
        handleApiRoute('/api/account', () => import('./functions/api/account.js'))
      );
      server.middlewares.use(
        '/api/billing',
        handleApiRoute('/api/billing', () => import('./functions/api/billing.js'))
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
          'icone-180.png',
          'icone-app-192.png',
          'icone-app-512.png',
          'logo-512.png',
          'icon.svg',
          'og-image.png',
          'apple-touch-icon.png',
        ],
        manifest: {
          id: '/',
          name: 'Zando — Cahier de boutique vocal',
          short_name: 'Zando',
          description:
            "Parlez, l'IA range votre boutique. Produits, ventes, crédits clients, dépenses et stock en FCFA. Français, haoussa et zarma.",
          start_url: '/app',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#E2EBC9',
          theme_color: '#3D7A3E',
          lang: 'fr',
          categories: ['business', 'finance', 'productivity'],
          icons: [
            {
              src: '/icone-app-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/icone-app-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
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
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff2}'],
          globIgnores: ['assets/aistudio/**'],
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
