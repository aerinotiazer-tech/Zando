/**
 * Cloudflare Worker / Pages Function: POST /api/referral
 * Enforces strict server-side input validation, IP rate limiting (10 attempts/hour/IP),
 * and authenticated Supabase Bearer verification on all protected referral routes.
 */

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://zando.rachid-rad-c17.workers.dev',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

const CODE_ATTEMPTS_PER_HOUR_PER_IP = 10;
const HOUR_MS = 60 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Sliding window per IP for code validation / claim attempts
const ipAttemptMap = new Map();

export function checkCodeRateLimitForIp(ipKey, now = Date.now()) {
  const cleanIp = String(ipKey || 'unknown').slice(0, 128);
  const prev = ipAttemptMap.get(cleanIp) ?? [];
  const withinHour = prev.filter((ts) => now - ts < HOUR_MS);

  if (withinHour.length >= CODE_ATTEMPTS_PER_HOUR_PER_IP) {
    const oldest = withinHour[0];
    const retryAfterSec = Math.max(60, Math.ceil((HOUR_MS - (now - oldest)) / 1000));
    ipAttemptMap.set(cleanIp, withinHour);
    return {
      allowed: false,
      retryAfterSec,
      message:
        'Trop de tentatives de code de parrainage (10 par heure maximum). Réessayez dans un instant.',
    };
  }

  withinHour.push(now);
  ipAttemptMap.set(cleanIp, withinHour);

  if (ipAttemptMap.size > 5000) {
    for (const [k, list] of ipAttemptMap.entries()) {
      const fresh = list.filter((ts) => now - ts < HOUR_MS);
      if (fresh.length === 0) ipAttemptMap.delete(k);
      else ipAttemptMap.set(k, fresh);
    }
  }

  return { allowed: true, retryAfterSec: 0, message: '' };
}

function getClientIp(request) {
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get('X-Forwarded-For');
  if (forwarded && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = request.headers.get('X-Real-IP');
  if (realIp && realIp.trim()) return realIp.trim();
  return 'local-client';
}

function resolveAllowedOrigin(request, env) {
  const origin = request?.headers?.get('Origin')?.trim() || '';
  if (!origin) return '';
  if (DEFAULT_ALLOWED_ORIGINS.has(origin)) return origin;
  const configured = env?.APP_ORIGIN ? String(env.APP_ORIGIN).trim() : '';
  if (configured && origin === configured) return origin;
  try {
    const reqOrigin = new URL(request.url).origin;
    if (origin === reqOrigin) return origin;
  } catch {
    // Ignore malformed URL
  }
  return '';
}

function buildCorsHeaders(request, env) {
  const allowedOrigin = resolveAllowedOrigin(request, env);
  if (!allowedOrigin) return {};
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    Vary: 'Origin',
  };
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function getSupabaseConfig(env) {
  const supabaseUrl = (env?.SUPABASE_URL || env?.VITE_SUPABASE_URL || '')
    .toString()
    .trim()
    .replace(/\/+$/, '');
  const supabaseAnonKey = (env?.SUPABASE_ANON_KEY || env?.VITE_SUPABASE_ANON_KEY || '')
    .toString()
    .trim();
  if (!supabaseUrl || !supabaseAnonKey || !/^https:\/\//i.test(supabaseUrl)) {
    return null;
  }
  return { supabaseUrl, supabaseAnonKey };
}

async function verifyAuthenticatedUser(request, cfg) {
  const authHeader = request.headers.get('Authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const token = match ? match[1].trim() : '';
  if (!token || token.length < 20 || token.length > 4096) {
    return null;
  }

  try {
    const res = await fetch(`${cfg.supabaseUrl}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.id !== 'string' || !data.id.trim()) {
      return null;
    }
    return { id: data.id.trim(), token };
  } catch {
    return null;
  }
}

async function callSupabaseRpc(cfg, rpcName, params, bearerToken = null) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: cfg.supabaseAnonKey,
    Authorization: `Bearer ${bearerToken || cfg.supabaseAnonKey}`,
  };
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${rpcName}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params || {}),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await res.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return { ok: res.ok, status: res.status, data: parsed };
}

function cleanCodeInput(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export async function onRequestOptions(context = {}) {
  const req = context.request;
  const env = context.env;
  const corsHeaders = buildCorsHeaders(req, env);
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}

export async function onRequestPost(context) {
  const corsHeaders = buildCorsHeaders(context.request, context.env);

  try {
    const originHeader = context.request.headers.get('Origin');
    if (originHeader && !resolveAllowedOrigin(context.request, context.env)) {
      return jsonResponse({ error: 'Origine non autorisée.' }, 403, corsHeaders);
    }

    const cfg = getSupabaseConfig(context.env);
    if (!cfg) {
      return jsonResponse(
        { error: 'Service parrainage non configuré sur ce serveur.' },
        503,
        corsHeaders
      );
    }

    let body;
    try {
      body = await context.request.json();
    } catch {
      return jsonResponse({ error: 'Requête invalide.' }, 400, corsHeaders);
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Requête invalide.' }, 400, corsHeaders);
    }

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const clientIp = getClientIp(context.request);

    // 1. Validate referral code during signup (rate-limited: 10 attempts/hour/IP)
    if (action === 'validate') {
      const rate = checkCodeRateLimitForIp(clientIp);
      if (!rate.allowed) {
        return jsonResponse(
          { valid: false, rateLimited: true, error: rate.message },
          429,
          { ...corsHeaders, 'Retry-After': String(rate.retryAfterSec) }
        );
      }

      const code = cleanCodeInput(body.code);
      if (code.length < 3 || code.length > 24) {
        return jsonResponse(
          { valid: false, error: 'Code de parrainage invalide (6 caractères attendus).' },
          400,
          corsHeaders
        );
      }

      const rpcRes = await callSupabaseRpc(cfg, 'validate_referral_code', {
        p_code: code,
      });
      if (!rpcRes.ok || !rpcRes.data || typeof rpcRes.data !== 'object') {
        return jsonResponse(
          { valid: false, error: 'Vérification impossible pour le moment.' },
          502,
          corsHeaders
        );
      }

      const valid = Boolean(rpcRes.data.valid);
      if (!valid) {
        return jsonResponse(
          {
            valid: false,
            error:
              "Ce code de parrainage n'existe pas. Vérifiez-le ou laissez le champ vide.",
          },
          200,
          corsHeaders
        );
      }

      return jsonResponse(
        {
          valid: true,
          code: typeof rpcRes.data.code === 'string' ? rpcRes.data.code : code,
        },
        200,
        corsHeaders
      );
    }

    // All remaining actions strictly require an authenticated user
    const authUser = await verifyAuthenticatedUser(context.request, cfg);
    if (!authUser) {
      return jsonResponse(
        { error: 'Connexion requise pour accéder au parrainage.' },
        401,
        corsHeaders
      );
    }

    if (action === 'claim') {
      const rate = checkCodeRateLimitForIp(clientIp);
      if (!rate.allowed) {
        return jsonResponse(
          { ok: false, rateLimited: true, error: rate.message },
          429,
          { ...corsHeaders, 'Retry-After': String(rate.retryAfterSec) }
        );
      }

      const code = cleanCodeInput(body.code);
      if (code.length < 3 || code.length > 24) {
        return jsonResponse(
          { ok: false, error: 'Code de parrainage invalide.' },
          400,
          corsHeaders
        );
      }

      const shopId =
        typeof body.shopId === 'string' && UUID_RE.test(body.shopId)
          ? body.shopId
          : null;
      const shopName =
        typeof body.shopName === 'string' ? body.shopName.trim().slice(0, 120) : '';
      const city =
        typeof body.city === 'string' && body.city.trim()
          ? body.city.trim().slice(0, 80)
          : 'Niamey';

      const rpcRes = await callSupabaseRpc(
        cfg,
        'claim_referral_code',
        {
          p_code: code,
          p_shop_id: shopId,
          p_shop_name: shopName || null,
          p_city: city,
        },
        authUser.token
      );

      if (!rpcRes.ok || !rpcRes.data) {
        return jsonResponse(
          { ok: false, error: "Impossible d'enregistrer le code de parrainage." },
          502,
          corsHeaders
        );
      }
      return jsonResponse(rpcRes.data, 200, corsHeaders);
    }

    if (action === 'state') {
      const rpcRes = await callSupabaseRpc(
        cfg,
        'get_my_referral_state',
        {},
        authUser.token
      );
      if (!rpcRes.ok || !rpcRes.data) {
        return jsonResponse(
          { error: 'Impossible de charger les données de parrainage.' },
          502,
          corsHeaders
        );
      }
      return jsonResponse(rpcRes.data, 200, corsHeaders);
    }

    if (action === 'mark_notified') {
      await callSupabaseRpc(
        cfg,
        'mark_referral_notifications_seen',
        {},
        authUser.token
      );
      return jsonResponse({ ok: true }, 200, corsHeaders);
    }

    if (action === 'ambassador_shops') {
      const rpcRes = await callSupabaseRpc(
        cfg,
        'get_my_ambassador_shops',
        {},
        authUser.token
      );
      if (!rpcRes.ok || !rpcRes.data) {
        return jsonResponse(
          { ok: false, error: 'Accès refusé ou données indisponibles.' },
          403,
          corsHeaders
        );
      }
      if (rpcRes.data.ok === false) {
        return jsonResponse(rpcRes.data, 403, corsHeaders);
      }
      return jsonResponse(rpcRes.data, 200, corsHeaders);
    }

    if (action === 'admin_dashboard') {
      const rpcRes = await callSupabaseRpc(
        cfg,
        'admin_get_ambassadors_dashboard',
        {},
        authUser.token
      );
      if (!rpcRes.ok || !rpcRes.data) {
        return jsonResponse({ ok: false, error: 'Accès administrateur requis.' }, 403, corsHeaders);
      }
      if (rpcRes.data.ok === false) {
        return jsonResponse(rpcRes.data, 403, corsHeaders);
      }
      return jsonResponse(rpcRes.data, 200, corsHeaders);
    }

    if (action === 'admin_set_type') {
      const nextType = body.type === 'ambassadeur' ? 'ambassadeur' : 'normal';
      if (typeof body.userId === 'string' && UUID_RE.test(body.userId)) {
        const rpcRes = await callSupabaseRpc(
          cfg,
          'admin_set_account_type',
          { p_user_id: body.userId, p_type: nextType },
          authUser.token
        );
        if (!rpcRes.ok || !rpcRes.data || rpcRes.data.ok === false) {
          return jsonResponse(
            rpcRes.data || { ok: false, error: 'Action administrateur refusée.' },
            403,
            corsHeaders
          );
        }
        return jsonResponse(rpcRes.data, 200, corsHeaders);
      }
      if (typeof body.email === 'string' && body.email.includes('@')) {
        const rpcRes = await callSupabaseRpc(
          cfg,
          'admin_set_account_type_by_email',
          { p_email: body.email.trim().slice(0, 160), p_type: nextType },
          authUser.token
        );
        if (!rpcRes.ok || !rpcRes.data || rpcRes.data.ok === false) {
          return jsonResponse(
            rpcRes.data || { ok: false, error: 'Action administrateur refusée.' },
            403,
            corsHeaders
          );
        }
        return jsonResponse(rpcRes.data, 200, corsHeaders);
      }
      return jsonResponse({ ok: false, error: 'Cible invalide.' }, 400, corsHeaders);
    }

    return jsonResponse({ error: 'Action inconnue.' }, 400, corsHeaders);
  } catch {
    return jsonResponse(
      { error: 'Erreur serveur lors du traitement du parrainage.' },
      500,
      corsHeaders
    );
  }
}
