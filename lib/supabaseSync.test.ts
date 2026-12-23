import test from 'node:test';
import assert from 'node:assert/strict';
import { generateUuidV4, translateAuthError } from './supabaseSync';

const UUID_V4_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

test('generateUuidV4 returns valid unique RFC4122 v4 UUIDs', () => {
  const ids = new Set<string>();
  for (let i = 0; i < 20; i += 1) {
    const id = generateUuidV4();
    assert.match(id, UUID_V4_RE);
    ids.add(id);
  }
  assert.equal(ids.size, 20);
});

test('translateAuthError translates common Supabase Auth errors cleanly in French', () => {
  assert.equal(
    translateAuthError('Invalid login credentials'),
    'E-mail ou mot de passe incorrect.'
  );
  assert.equal(
    translateAuthError('Email not confirmed'),
    'Veuillez confirmer votre e-mail en cliquant sur le lien reçu avant de vous connecter.'
  );
  assert.equal(
    translateAuthError('User already registered'),
    'Si cet e-mail peut être utilisé, vous recevrez un lien de vérification. Sinon, essayez de vous connecter ou « Mot de passe oublié ».'
  );
  assert.equal(
    translateAuthError('SUPABASE_NOT_CONFIGURED'),
    "Le service de comptes n'est pas encore activé sur ce serveur."
  );
  assert.equal(
    translateAuthError('New password should be different from the old password.'),
    'Choisissez un mot de passe différent de l’ancien.'
  );
  assert.equal(
    translateAuthError('Email link is invalid or has expired'),
    'Ce lien de réinitialisation a expiré ou n’est plus valide. Demandez un nouveau lien.'
  );
});
