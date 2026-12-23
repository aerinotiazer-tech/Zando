import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as geminiPost } from './gemini.js';
import { onRequestDelete as accountDelete } from './account.js';

const MOCK_ENV = {
  GEMINI_API_KEY: 'test-gemini-key',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
};

test('/api/gemini rejects disallowed Origin with 403', async () => {
  const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/gemini', {
    method: 'POST',
    headers: {
      Origin: 'https://evil-site.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: 'bonjour' }),
  });
  const res = await geminiPost({ request: req, env: MOCK_ENV });
  assert.equal(res.status, 403);
});

test('/api/gemini rejects unauthenticated calls with 401', async () => {
  const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/gemini', {
    method: 'POST',
    headers: {
      Origin: 'https://zando.rachid-rad-c17.workers.dev',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: 'vendu 2 riz' }),
  });
  const res = await geminiPost({ request: req, env: MOCK_ENV });
  assert.equal(res.status, 401);
});

test('/api/account rejects disallowed Origin with 403', async () => {
  const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/account', {
    method: 'DELETE',
    headers: {
      Origin: 'https://evil-site.example',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirm: 'SUPPRIMER' }),
  });
  const res = await accountDelete({ request: req, env: MOCK_ENV });
  assert.equal(res.status, 403);
});

test('/api/account rejects unauthenticated deletion with 401', async () => {
  const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/account', {
    method: 'DELETE',
    headers: {
      Origin: 'https://zando.rachid-rad-c17.workers.dev',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ confirm: 'SUPPRIMER' }),
  });
  const res = await accountDelete({ request: req, env: MOCK_ENV });
  assert.equal(res.status, 401);
});

test('/api/gemini routes audio to Gemini first (before Groq Whisper) and preserves Hausa language', async () => {
  const originalFetch = globalThis.fetch;
  const calledUrls: string[] = [];
  let geminiPayload: Record<string, unknown> | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calledUrls.push(url);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'user-ha-1' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/consume_ai_quota')) {
      return new Response(
        JSON.stringify({
          allowed: true,
          plan: 'free',
          period_key: '2026-12',
          used: 1,
          limit: 30,
          enforced: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (url.includes('generativelanguage.googleapis.com/v1beta/interactions')) {
      geminiPayload = JSON.parse(String(init?.body || '{}'));
      return new Response(
        JSON.stringify({
          output_text: JSON.stringify({
            intent: 'question',
            language: 'ha',
            transcript: 'Barka da yamma, nawa ne bashi na?',
            actions: [],
            answer: 'To, za mu yi magana da Hausa. Yanzu bashin da ake bi ka 0 FCFA ne.',
            needs_clarification: null,
          }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('unexpected call: ' + url, { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/gemini', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: 'Bearer ' + 'a'.repeat(40),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        audioBase64: 'UklGRg==',
        audioMimeType: 'audio/webm',
        snapshot: {},
      }),
    });
    const res = await geminiPost({
      request: req,
      env: { ...MOCK_ENV, GROQ_API_KEY: 'test-groq-key' },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.language, 'ha');
    assert.equal(data.meta?.provider, 'gemini');
    assert.equal(data.meta?.transcriptionProvider, 'gemini');
    assert.equal(
      calledUrls.some((u) => u.includes('api.groq.com')),
      false,
      'Groq Whisper should NOT intercept audio before Gemini'
    );
    assert.equal((geminiPayload as { model?: string } | null)?.model, 'gemini-3.5-flash-lite');
    assert.equal(
      String((geminiPayload as { system_instruction?: string } | null)?.system_instruction || '').includes(
        'Réponds toujours en français simple'
      ),
      false
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/gemini Groq Whisper fallback does not force language=fr', async () => {
  const originalFetch = globalThis.fetch;
  let capturedFormData: FormData | null = null;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'user-ha-2' }), { status: 200 });
    }
    if (url.includes('generativelanguage.googleapis.com')) {
      return new Response('boom', { status: 503 });
    }
    if (url.includes('api.groq.com/openai/v1/audio/transcriptions')) {
      capturedFormData = init?.body as FormData;
      return new Response(JSON.stringify({ text: 'Na sayar da buhu biyu' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('api.groq.com/openai/v1/chat/completions')) {
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  intent: 'question',
                  language: 'ha',
                  transcript: 'Na sayar da buhu biyu',
                  actions: [],
                  answer: 'Na gane.',
                  needs_clarification: null,
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('unexpected: ' + url, { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/gemini', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: 'Bearer ' + 'b'.repeat(40),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        audioBase64: 'UklGRg==',
        audioMimeType: 'audio/webm',
        snapshot: {},
      }),
    });
    const res = await geminiPost({
      request: req,
      env: { ...MOCK_ENV, GROQ_API_KEY: 'test-groq-key' },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.meta?.transcriptionProvider, 'groq-whisper');
    assert.equal(data.language, 'ha');
    assert.ok(capturedFormData, 'Whisper FormData should have been sent');
    assert.equal(
      (capturedFormData as FormData).get('language'),
      null,
      'Whisper must not force language=fr'
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/gemini returns HTTP 402 QUOTA_EXCEEDED when monthly free quota is reached', async () => {
  const originalFetch = globalThis.fetch;
  let aiCalled = false;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-limit' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/consume_ai_quota')) {
      return new Response(
        JSON.stringify({
          allowed: false,
          plan: 'free',
          period_key: '2027-02',
          used: 30,
          limit: 30,
          enforced: true,
        }),
        { status: 200 }
      );
    }
    aiCalled = true;
    return new Response('should not call AI', { status: 500 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/gemini', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: 'Bearer ' + 'c'.repeat(40),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'bilan du jour', snapshot: {} }),
    });
    const res = await geminiPost({ request: req, env: MOCK_ENV });
    assert.equal(res.status, 402);
    const data = await res.json();
    assert.equal(data.code, 'QUOTA_EXCEEDED');
    assert.equal(data.quota.used, 30);
    assert.equal(aiCalled, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('/api/gemini refunds monthly quota when all upstream AI providers fail', async () => {
  const originalFetch = globalThis.fetch;
  let refunded = false;

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'u-refund' }), { status: 200 });
    }
    if (url.includes('/rest/v1/rpc/consume_ai_quota')) {
      return new Response(
        JSON.stringify({
          allowed: true,
          plan: 'free',
          period_key: '2027-02',
          used: 5,
          limit: 30,
          enforced: true,
        }),
        { status: 200 }
      );
    }
    if (url.includes('/rest/v1/rpc/refund_ai_quota')) {
      refunded = true;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    return new Response('upstream error', { status: 503 });
  }) as typeof fetch;

  try {
    const req = new Request('https://zando.rachid-rad-c17.workers.dev/api/gemini', {
      method: 'POST',
      headers: {
        Origin: 'https://zando.rachid-rad-c17.workers.dev',
        Authorization: 'Bearer ' + 'd'.repeat(40),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'vendu 1 riz', snapshot: {} }),
    });
    const res = await geminiPost({ request: req, env: MOCK_ENV });
    assert.ok(res.status >= 500);
    assert.equal(refunded, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


