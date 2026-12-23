import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as billingPost } from './billing.js';

const MOCK_ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
  AIRTEL_MONEY_NUMBER: '90 11 22 33',
};

const VALID_TOKEN = 'x'.repeat(40);
const PAYMENT_UUID = '11111111-1111-4111-8111-111111111111';
const SHOP_UUID = '22222222-2222-4222-8222-222222222222';

test('/api/billing rejects disallowed Origin with 403', async () => {
  const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
    method: 'POST',
    headers: {
      Origin: 'https://evil-site.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'status' }),
  });
  const res = await billingPost({ request: req, env: MOCK_ENV });
  assert.equal(res.status, 403);
});

test('/api/billing rejects unauthenticated requests with 401', async () => {
  const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
    method: 'POST',
    headers: {
      Origin: 'https://zando.rachid-rad-c17.workers.dev',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action: 'status' }),
  });
  const res = await billingPost({ request: req, env: MOCK_ENV });
  assert.equal(res.status, 401);
});

test('/api/billing ignores client-supplied amount on submit_payment', async () => {
  const originalFetch = globalThis.fetch;
  let capturedRpcBody: Record<string, unknown> | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-1', email: 'shop@test.ne' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/submit_airtel_payment')) {
      capturedRpcBody = JSON.parse(String(init?.body || '{}'));
      return new Response(
        JSON.stringify({
          ok: true,
          payment: {
            id: PAYMENT_UUID,
            plan: 'plus',
            billing_period: 'monthly',
            amount_fcfa: 1000,
            transaction_id: 'MP261223.9999',
            status: 'pending',
            created_at: '2026-12-23T10:00:00Z',
          },
        }),
        { status: 200 }
      );
    }
    return new Response('unexpected: ' + url, { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: `Bearer ${VALID_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'submit_payment',
        plan: 'plus',
        billingPeriod: 'monthly',
        transactionId: 'MP261223.9999',
        amountFcfa: 1, // Attempted price tampering
      }),
    });
    const res = await billingPost({ request: req, env: MOCK_ENV });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.payment.amountFcfa, 1000);
    assert.equal((capturedRpcBody as Record<string, unknown> | null)?.amount_fcfa, undefined);
    assert.equal((capturedRpcBody as Record<string, unknown> | null)?.p_amount_fcfa, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/billing returns 409 for duplicate/rejected Airtel Money transaction ID', async () => {
  const originalFetch = globalThis.fetch;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-1', email: 'shop@test.ne' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/submit_airtel_payment')) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'Cet ID de transaction Airtel Money a déjà été utilisé.',
        }),
        { status: 200 }
      );
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: `Bearer ${VALID_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'submit_payment',
        plan: 'pro',
        billingPeriod: 'annual',
        transactionId: 'USED-TX-123456',
      }),
    });
    const res = await billingPost({ request: req, env: MOCK_ENV });
    assert.equal(res.status, 409);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/billing returns 403 when non-admin calls admin_list_payments', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-normal', email: 'user@test.ne' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/admin_list_subscription_payments')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Accès réservé à l’administrateur Zando.' }),
        { status: 200 }
      );
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: `Bearer ${VALID_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'admin_list_payments' }),
    });
    const res = await billingPost({ request: req, env: MOCK_ENV });
    assert.equal(res.status, 403);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/billing rejects invalid employee invite or excess limit cleanly', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-pro', email: 'owner@test.ne' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/add_shop_employee_by_email')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Limite atteinte : maximum 3 employés par boutique Pro.' }),
        { status: 200 }
      );
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: `Bearer ${VALID_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'invite_employee',
        shopId: SHOP_UUID,
        email: 'emp4@test.ne',
      }),
    });
    const res = await billingPost({ request: req, env: MOCK_ENV });
    assert.equal(res.status, 400);
    const data = await res.json();
    assert.match(data.error, /3 employés/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/billing admin_review_payment approves or rejects validated UUID', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-admin', email: 'rachid.rad@icloud.com' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/admin_review_subscription_payment')) {
      const parsed = JSON.parse(String(init?.body || '{}'));
      assert.equal(parsed.p_payment_id, PAYMENT_UUID);
      assert.equal(parsed.p_decision, 'approved');
      return new Response(JSON.stringify({ ok: true, status: 'approved' }), { status: 200 });
    }
    return new Response('unexpected', { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/billing', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: `Bearer ${VALID_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'admin_review_payment',
        paymentId: PAYMENT_UUID,
        decision: 'approved',
        note: 'Reçu OK',
      }),
    });
    const res = await billingPost({ request: req, env: MOCK_ENV });
    assert.equal(res.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
