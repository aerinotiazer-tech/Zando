import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRecoveryFromUrl,
  shouldRedirectToRecoveryRoute,
  translateRecoveryUrlError,
  validateNewPassword,
} from './authRecovery';

test('parseRecoveryFromUrl detects implicit hash type=recovery', () => {
  const res = parseRecoveryFromUrl('', '#access_token=abc&refresh_token=xyz&type=recovery');
  assert.equal(res.isRecovery, true);
  assert.equal(res.hasError, false);
  assert.equal(res.errorMessage, '');
});

test('parseRecoveryFromUrl detects query type=recovery', () => {
  const res = parseRecoveryFromUrl('?type=recovery&code=123', '');
  assert.equal(res.isRecovery, true);
  assert.equal(res.hasError, false);
});

test('parseRecoveryFromUrl translates expired/invalid link errors to French', () => {
  const res = parseRecoveryFromUrl(
    '',
    '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired'
  );
  assert.equal(res.isRecovery, false);
  assert.equal(res.hasError, true);
  assert.equal(
    res.errorMessage,
    'Ce lien de réinitialisation a expiré ou n’est plus valide. Demande un nouveau lien.'
  );
});

test('translateRecoveryUrlError handles unknown error codes cleanly', () => {
  assert.equal(
    translateRecoveryUrlError('server_error', 'something went wrong'),
    'Impossible d’ouvrir le lien de réinitialisation. Demande un nouveau lien.'
  );
});

test('validateNewPassword enforces min length, max length, and confirmation match', () => {
  assert.equal(
    validateNewPassword('12345', '12345'),
    'Le mot de passe doit contenir au moins 6 caractères.'
  );
  assert.equal(
    validateNewPassword('abcdef', 'abcdeg'),
    'Les deux mots de passe ne correspondent pas.'
  );
  assert.equal(
    validateNewPassword('a'.repeat(129), 'a'.repeat(129)),
    'Le mot de passe est trop long (maximum 128 caractères).'
  );
  assert.equal(validateNewPassword('monNouveauMotDePasse2026', 'monNouveauMotDePasse2026'), null);
});

test('shouldRedirectToRecoveryRoute catches recovery links landing on / or /app', () => {
  assert.equal(shouldRedirectToRecoveryRoute('/', '', '#type=recovery'), true);
  assert.equal(shouldRedirectToRecoveryRoute('/app', '', '#error=access_denied&error_code=otp_expired'), true);
  assert.equal(shouldRedirectToRecoveryRoute('/connexion', '', '#type=recovery'), false);
  assert.equal(shouldRedirectToRecoveryRoute('/reinitialiser-mot-de-passe', '', '#type=recovery'), false);
  assert.equal(shouldRedirectToRecoveryRoute('/', '?ref=ABC234', ''), false);
});
