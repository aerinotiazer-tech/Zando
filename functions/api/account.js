/**
 * Cloudflare Worker / Pages Function: POST|DELETE /api/account
 * Allows an authenticated user to permanently delete their own shop data
 * (via Supabase RPC `delete_my_data`) and, when SUPABASE_SERVICE_ROLE_KEY is
 * configured as a server-only secret, delete their Supabase Auth account.
 */

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://zando.rachid-rad-c17.workers.dev',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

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
  const serviceRoleKey = (env?.SUPABASE_SERVICE_ROLE_KEY || '').toString().trim();

  if (!supabaseUrl || !supabaseAnonKey || !/^https:\/\//i.test(supabaseUrl)) {
    return null;
  }
  return { supabaseUrl, supabaseAnonKey, serviceRoleKey };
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

export async function onRequestOptions(context = {}) {
  const corsHeaders = buildCorsHeaders(context.request, context.env);
  return new Response(null, {
    status: 204,
    headers: {
      ...corsHeaders,
      'Access-Control-Allow-Methods': 'POST, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  });
}

async function handleDeleteAccount(context) {
  const corsHeaders = buildCorsHeaders(context.request, context.env);

  try {
    const originHeader = context.request.headers.get('Origin');
    if (originHeader && !resolveAllowedOrigin(context.request, context.env)) {
      return jsonResponse({ error: 'Origine non autorisée.' }, 403, corsHeaders);
    }

    const cfg = getSupabaseConfig(context.env);
    if (!cfg) {
      return jsonResponse(
        { error: "Le service de compte n'est pas configuré pour le moment." },
        503,
        corsHeaders
      );
    }

    const authUser = await verifyAuthenticatedUser(context.request, cfg);
    if (!authUser) {
      return jsonResponse(
        { error: 'Connexion requise pour supprimer votre compte.' },
        401,
        corsHeaders
      );
    }

    // Require explicit confirmation string to prevent accidental deletion
    let confirmText = '';
    try {
      const contentType = context.request.headers.get('Content-Type') || '';
      if (contentType.includes('application/json')) {
        const body = await context.request.json();
        confirmText = typeof body?.confirm === 'string' ? body.confirm.trim() : '';
      }
    } catch {
      confirmText = '';
    }
    if (confirmText !== 'SUPPRIMER') {
      return jsonResponse(
        { error: 'Veuillez confirmer la suppression en saisissant SUPPRIMER.' },
        400,
        corsHeaders
      );
    }

    // 1. Wipe user's own shops, records, onboarding & referral links via RLS-safe RPC
    const rpcRes = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/delete_my_data`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: cfg.supabaseAnonKey,
        Authorization: `Bearer ${authUser.token}`,
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(15_000),
    });

    if (!rpcRes.ok) {
      return jsonResponse(
        {
          error:
            "Impossible de supprimer vos données pour le moment. Réessayez ou contactez le support Zando.",
        },
        502,
        corsHeaders
      );
    }

    // 2. If server-only service role secret is present, delete the Auth user row as well
    let authDeleted = false;
    if (cfg.serviceRoleKey) {
      const adminRes = await fetch(
        `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authUser.id)}`,
        {
          method: 'DELETE',
          headers: {
            apikey: cfg.serviceRoleKey,
            Authorization: `Bearer ${cfg.serviceRoleKey}`,
          },
          signal: AbortSignal.timeout(10_000),
        }
      );
      authDeleted = adminRes.ok;
    }

    return jsonResponse(
      {
        ok: true,
        dataDeleted: true,
        authDeleted,
        message: authDeleted
          ? 'Votre compte et toutes vos données ont été supprimés.'
          : 'Toutes vos données boutique ont été supprimées. Votre session va être fermée.',
      },
      200,
      corsHeaders
    );
  } catch {
    return jsonResponse(
      { error: 'Impossible de supprimer votre compte pour le moment. Réessayez.' },
      500,
      corsHeaders
    );
  }
}

export async function onRequestPost(context) {
  return handleDeleteAccount(context);
}

export async function onRequestDelete(context) {
  return handleDeleteAccount(context);
}
