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
