/**
 * Cloudflare Worker / Pages Function: POST /api/billing
 * Server-side enforcement for:
 * - Subscription status (Gratuit / Plus / Pro, Pioneer -30%, Referral stacking, Expiry -> Gratuit)
 * - Manual Airtel Money payment submission (exact FCFA computed server-side, single-use tx ID)
 * - Protected Admin review (approve +30d/+365d or reject keeping tx ID permanently blocked)
 * - Pro employee management (max 3 employees per shop)
 */

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://zando.rachid-rad-c17.workers.dev',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_FREE_LIMIT_EFFECTIVE_AT = '2027-01-22T00:00:00Z';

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
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || typeof data.id !== 'string' || !data.id.trim()) {
      return null;
    }
    return {
      id: data.id.trim(),
      email: typeof data.email === 'string' ? data.email.trim().toLowerCase() : '',
      token,
    };
  } catch {
    return null;
  }
}

async function callSupabaseRpc(cfg, rpcName, params, bearerToken) {
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${rpcName}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: cfg.supabaseAnonKey,
      Authorization: `Bearer ${bearerToken}`,
    },
    body: JSON.stringify(params || {}),
    signal: AbortSignal.timeout(8_000),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

function normalizeTxId(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

function formatPayment(row) {
  if (!row || typeof row !== 'object') return null;
  return {
    id: String(row.id || ''),
    userId: typeof row.user_id === 'string' ? row.user_id : undefined,
    userEmail: typeof row.user_email === 'string' ? row.user_email : undefined,
    shopName: typeof row.shop_name === 'string' ? row.shop_name : undefined,
    referenceCode:
      typeof row.reference_code === 'string' ? row.reference_code : undefined,
    plan: row.plan === 'pro' ? 'pro' : 'plus',
    billingPeriod: row.billing_period === 'annual' ? 'annual' : 'monthly',
    amountFcfa: Math.round(Number(row.amount_fcfa) || 0),
    isPioneerPrice: Boolean(row.is_pioneer_price),
    transactionId: String(row.transaction_id || ''),
    status:
      row.status === 'approved' || row.status === 'rejected'
        ? row.status
        : 'pending',
    adminNote: typeof row.admin_note === 'string' ? row.admin_note : '',
    reviewedAt: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

function formatStatusPayload(raw, env) {
  const cfg = raw?.config && typeof raw.config === 'object' ? raw.config : {};
  const quota = raw?.quota && typeof raw.quota === 'object' ? raw.quota : {};
  const envAirtel = String(
    env?.AIRTEL_MONEY_NUMBER || env?.VITE_AIRTEL_MONEY_NUMBER || ''
  ).trim();
  const envSupport = String(env?.SUPPORT_WHATSAPP_NUMBER || '').trim();
  const envEffective = String(env?.FREE_LIMIT_EFFECTIVE_AT || '').trim();

  const rawCfgAirtel =
    typeof cfg.airtel_money_number === 'string' ? cfg.airtel_money_number.trim() : '';
  const airtelMoneyNumber =
    envAirtel ||
    (rawCfgAirtel && rawCfgAirtel !== '[TON NUMÉRO]' ? rawCfgAirtel : '') ||
    '+227 88 27 00 88';
  const supportWhatsappNumber =
    envSupport ||
    (typeof cfg.support_whatsapp_number === 'string' &&
      cfg.support_whatsapp_number.trim()) ||
    '+227 88 27 00 88, +261 32 62 036 21';
  const freeLimitEffectiveAt =
    envEffective ||
    (typeof cfg.free_limit_effective_at === 'string' &&
      cfg.free_limit_effective_at.trim()) ||
    DEFAULT_FREE_LIMIT_EFFECTIVE_AT;

  return {
    plan:
      raw?.plan === 'pro' || raw?.plan === 'plus' || raw?.plan === 'free'
        ? raw.plan
        : 'free',
    storedPlan:
      raw?.stored_plan === 'pro' ||
      raw?.stored_plan === 'plus' ||
      raw?.stored_plan === 'free'
        ? raw.stored_plan
        : 'free',
    expired: Boolean(raw?.expired),
    planExpiresAt:
      typeof raw?.plan_expires_at === 'string' ? raw.plan_expires_at : null,
    isPioneer: Boolean(raw?.is_pioneer),
    pioneerNumber:
      typeof raw?.pioneer_number === 'number' ? raw.pioneer_number : null,
    referenceCode: String(raw?.reference_code || ''),
    referralBonusDays: Math.max(0, Math.round(Number(raw?.referral_bonus_days) || 0)),
    shopCount: Math.max(0, Math.round(Number(raw?.shop_count) || 0)),
    quota: {
      periodKey: String(quota.period_key || new Date().toISOString().slice(0, 7)),
      used: Math.max(0, Math.round(Number(quota.used) || 0)),
      limit: Math.max(1, Math.round(Number(quota.limit) || 30)),
      enforced: Boolean(quota.enforced),
    },
    freeLimitEffectiveAt,
    airtelMoneyNumber,
    supportWhatsappNumber,
    latestPayment: formatPayment(raw?.latest_payment),
    isAdmin: Boolean(raw?.is_admin),
  };
}

export async function onRequestOptions(context = {}) {
  const corsHeaders = buildCorsHeaders(context.request, context.env);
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
        { error: 'Service de facturation indisponible.' },
        503,
        corsHeaders
      );
    }

    const [authUser, body] = await Promise.all([
      verifyAuthenticatedUser(context.request, cfg),
      context.request.json().catch(() => null),
    ]);

    if (!authUser) {
      return jsonResponse(
        { error: 'Connecte-toi à ton compte Zando pour continuer.' },
        401,
        corsHeaders
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return jsonResponse({ error: 'Requête invalide.' }, 400, corsHeaders);
    }

    const action = typeof body.action === 'string' ? body.action.trim() : '';

    if (action === 'status') {
      const rpc = await callSupabaseRpc(
        cfg,
        'get_my_subscription_status',
        {},
        authUser.token
      );
      if (!rpc.ok || !rpc.data) {
        return jsonResponse(
          { error: 'Impossible de charger ton abonnement. Vérifie la mise à jour SQL.' },
          502,
          corsHeaders
        );
      }
      return jsonResponse(
        { ok: true, status: formatStatusPayload(rpc.data, context.env) },
        200,
        corsHeaders
      );
    }

    if (action === 'submit_payment') {
      const plan = body.plan === 'pro' ? 'pro' : body.plan === 'plus' ? 'plus' : '';
      const billingPeriod =
        body.billingPeriod === 'annual'
          ? 'annual'
          : body.billingPeriod === 'monthly'
          ? 'monthly'
          : '';
      const transactionId = String(body.transactionId || '').trim();
      const txNorm = normalizeTxId(transactionId);
      const shopName = String(body.shopName || '').trim().slice(0, 120);

      if (!plan || !billingPeriod) {
        return jsonResponse({ error: 'Offre ou durée invalide.' }, 400, corsHeaders);
      }
      if (txNorm.length < 6 || txNorm.length > 64 || !/^[A-Z0-9._-]+$/.test(txNorm)) {
        return jsonResponse(
          {
            error:
              'ID de transaction invalide (6 à 64 lettres ou chiffres).',
          },
          400,
          corsHeaders
        );
      }

      // Amount is intentionally NEVER read from the request body — computed strictly in PostgreSQL.
      const rpc = await callSupabaseRpc(
        cfg,
        'submit_airtel_payment',
        {
          p_plan: plan,
          p_billing_period: billingPeriod,
          p_transaction_id: transactionId,
          p_shop_name: shopName,
        },
        authUser.token
      );

      if (!rpc.ok) {
        return jsonResponse(
          { error: "Impossible d'enregistrer le paiement pour le moment." },
          502,
          corsHeaders
        );
      }
      if (!rpc.data?.ok) {
        const errMsg =
          typeof rpc.data?.error === 'string'
            ? rpc.data.error
            : 'Paiement refusé.';
        const isDuplicate = /déjà été utilisé/i.test(errMsg);
        return jsonResponse({ ok: false, error: errMsg }, isDuplicate ? 409 : 400, corsHeaders);
      }

      return jsonResponse(
        { ok: true, payment: formatPayment(rpc.data.payment) },
        200,
        corsHeaders
      );
    }

    if (action === 'admin_list_payments') {
      const rpc = await callSupabaseRpc(
        cfg,
        'admin_list_subscription_payments',
        {},
        authUser.token
      );
      if (!rpc.ok) {
        return jsonResponse(
          { error: 'Impossible de charger les paiements.' },
          502,
          corsHeaders
        );
      }
      if (!rpc.data?.ok) {
        return jsonResponse(
          { error: rpc.data?.error || 'Accès réservé à l’administrateur Zando.' },
          403,
          corsHeaders
        );
      }
      const payments = Array.isArray(rpc.data.payments)
        ? rpc.data.payments.map(formatPayment).filter(Boolean)
        : [];
      return jsonResponse(
        {
          ok: true,
          payments,
          stats: {
            pendingCount: Number(rpc.data.stats?.pending_count || 0),
            plusActive: Number(rpc.data.stats?.plus_active || 0),
            proActive: Number(rpc.data.stats?.pro_active || 0),
            pioneersCount: Number(rpc.data.stats?.pioneers_count || 0),
            pioneerCap: Number(rpc.data.stats?.pioneer_cap || 100),
          },
        },
        200,
        corsHeaders
      );
    }

    if (action === 'admin_review_payment') {
      const paymentId = String(body.paymentId || '').trim();
      const decision =
        body.decision === 'approved'
          ? 'approved'
          : body.decision === 'rejected'
          ? 'rejected'
          : '';
      const note = String(body.note || '').trim().slice(0, 300);

      if (!UUID_RE.test(paymentId) || !decision) {
        return jsonResponse({ error: 'Paramètres invalides.' }, 400, corsHeaders);
      }

      const rpc = await callSupabaseRpc(
        cfg,
        'admin_review_subscription_payment',
        {
          p_payment_id: paymentId,
          p_decision: decision,
          p_note: note,
        },
        authUser.token
      );

      if (!rpc.ok) {
        return jsonResponse(
          { error: 'Impossible de traiter ce paiement.' },
          502,
          corsHeaders
        );
      }
      if (!rpc.data?.ok) {
        const msg = String(rpc.data?.error || 'Action refusée.');
        const status = /administrateur/i.test(msg) ? 403 : 400;
        return jsonResponse({ ok: false, error: msg }, status, corsHeaders);
      }

      return jsonResponse({ ok: true, ...rpc.data }, 200, corsHeaders);
    }

    if (action === 'list_employees') {
      const shopId = String(body.shopId || '').trim();
      if (!UUID_RE.test(shopId)) {
        return jsonResponse({ error: 'Boutique invalide.' }, 400, corsHeaders);
      }
      const rpc = await callSupabaseRpc(
        cfg,
        'list_shop_employees',
        { p_shop_id: shopId },
        authUser.token
      );
      if (!rpc.ok || !rpc.data?.ok) {
        return jsonResponse(
          { ok: false, error: rpc.data?.error || 'Impossible de charger l’équipe.' },
          rpc.data?.error ? 403 : 502,
          corsHeaders
        );
      }
      const employees = Array.isArray(rpc.data.employees)
        ? rpc.data.employees.map((e) => ({
            userId: String(e.user_id || ''),
            email: String(e.email || ''),
            role: String(e.role || 'staff'),
            createdAt: String(e.created_at || ''),
          }))
        : [];
      return jsonResponse({ ok: true, employees }, 200, corsHeaders);
    }

    if (action === 'invite_employee') {
      const shopId = String(body.shopId || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      if (!UUID_RE.test(shopId) || !email || !email.includes('@')) {
        return jsonResponse({ error: 'E-mail ou boutique invalide.' }, 400, corsHeaders);
      }
      const rpc = await callSupabaseRpc(
        cfg,
        'add_shop_employee_by_email',
        { p_shop_id: shopId, p_email: email },
        authUser.token
      );
      if (!rpc.ok) {
        return jsonResponse(
          { error: "Impossible d'ajouter cet employé." },
          502,
          corsHeaders
        );
      }
      if (!rpc.data?.ok) {
        return jsonResponse(
          { ok: false, error: rpc.data?.error || 'Ajout refusé.' },
          400,
          corsHeaders
        );
      }
      return jsonResponse({ ok: true }, 200, corsHeaders);
    }

    if (action === 'remove_employee') {
      const shopId = String(body.shopId || '').trim();
      const employeeUserId = String(body.employeeUserId || '').trim();
      if (!UUID_RE.test(shopId) || !UUID_RE.test(employeeUserId)) {
        return jsonResponse({ error: 'Paramètres invalides.' }, 400, corsHeaders);
      }
      const rpc = await callSupabaseRpc(
        cfg,
        'remove_shop_employee',
        { p_shop_id: shopId, p_employee_user_id: employeeUserId },
        authUser.token
      );
      if (!rpc.ok || !rpc.data?.ok) {
        return jsonResponse(
          { ok: false, error: rpc.data?.error || 'Suppression refusée.' },
          400,
          corsHeaders
        );
      }
      return jsonResponse({ ok: true }, 200, corsHeaders);
    }

    return jsonResponse({ error: 'Action inconnue.' }, 400, corsHeaders);
  } catch {
    return jsonResponse(
      { error: 'Erreur serveur. Réessaie dans un instant.' },
      500,
      corsHeaders
    );
  }
}
