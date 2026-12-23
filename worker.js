import { onRequestOptions, onRequestPost } from './functions/api/gemini.js';
import {
  onRequestOptions as onReferralOptions,
  onRequestPost as onReferralPost,
} from './functions/api/referral.js';
import {
  onRequestDelete as onAccountDelete,
  onRequestOptions as onAccountOptions,
  onRequestPost as onAccountPost,
} from './functions/api/account.js';
import {
  onRequestOptions as onBillingOptions,
  onRequestPost as onBillingPost,
} from './functions/api/billing.js';

const SECURITY_HEADERS = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy': [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob:",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
  ].join('; '),
};

function withSecurityHeaders(response, pathname = '') {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }
  if (!headers.has('Cache-Control') && pathname) {
    if (pathname.startsWith('/assets/')) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (
      pathname === '/' ||
      pathname === '/index.html' ||
      pathname === '/sw.js' ||
      pathname.startsWith('/workbox-') ||
      pathname === '/manifest.webmanifest'
    ) {
      headers.set('Cache-Control', 'no-cache');
    } else if (/\.(png|jpg|jpeg|webp|svg|ico|woff2)$/i.test(pathname)) {
      headers.set('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400');
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function methodNotAllowed() {
  return withSecurityHeaders(
    new Response(JSON.stringify({ error: 'Méthode non autorisée.' }), {
      status: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
    })
  );
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    // Force HTTPS in production (skip localhost/127.0.0.1 dev requests)
    if (
      url.protocol === 'http:' &&
      url.hostname !== 'localhost' &&
      url.hostname !== '127.0.0.1'
    ) {
      const httpsUrl = new URL(request.url);
      httpsUrl.protocol = 'https:';
      return withSecurityHeaders(Response.redirect(httpsUrl.toString(), 301));
    }

    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/gemini') {
        if (request.method === 'OPTIONS') {
          return withSecurityHeaders(await onRequestOptions({ request, env, ctx }));
        }
        if (request.method === 'POST') {
          return withSecurityHeaders(await onRequestPost({ request, env, ctx }));
        }
        return methodNotAllowed();
      }

      if (url.pathname === '/api/referral') {
        if (request.method === 'OPTIONS') {
          return withSecurityHeaders(await onReferralOptions({ request, env, ctx }));
        }
        if (request.method === 'POST') {
          return withSecurityHeaders(await onReferralPost({ request, env, ctx }));
        }
        return methodNotAllowed();
      }

      if (url.pathname === '/api/account') {
        if (request.method === 'OPTIONS') {
          return withSecurityHeaders(await onAccountOptions({ request, env, ctx }));
        }
        if (request.method === 'POST') {
          return withSecurityHeaders(await onAccountPost({ request, env, ctx }));
        }
        if (request.method === 'DELETE') {
          return withSecurityHeaders(await onAccountDelete({ request, env, ctx }));
        }
        return methodNotAllowed();
      }

      if (url.pathname === '/api/billing') {
        if (request.method === 'OPTIONS') {
          return withSecurityHeaders(await onBillingOptions({ request, env, ctx }));
        }
        if (request.method === 'POST') {
          return withSecurityHeaders(await onBillingPost({ request, env, ctx }));
        }
        return methodNotAllowed();
      }

      return withSecurityHeaders(
        new Response(JSON.stringify({ error: 'Route introuvable.' }), {
          status: 404,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        })
      );
    }

    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse, url.pathname);
  },
};
