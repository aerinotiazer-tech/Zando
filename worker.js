import { onRequestOptions, onRequestPost } from './functions/api/gemini.js';
import {
  onRequestOptions as onReferralOptions,
  onRequestPost as onReferralPost,
} from './functions/api/referral.js';

const SECURITY_HEADERS = {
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

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/gemini') {
        if (request.method === 'OPTIONS') {
          return withSecurityHeaders(await onRequestOptions({ request, env, ctx }));
        }
        if (request.method === 'POST') {
          return withSecurityHeaders(await onRequestPost({ request, env, ctx }));
        }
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

      if (url.pathname === '/api/referral') {
        if (request.method === 'OPTIONS') {
          return withSecurityHeaders(await onReferralOptions({ request, env, ctx }));
        }
        if (request.method === 'POST') {
          return withSecurityHeaders(await onReferralPost({ request, env, ctx }));
        }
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
    return withSecurityHeaders(assetResponse);
  },
};
