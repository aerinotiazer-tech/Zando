export interface RecoveryUrlState {
  isRecovery: boolean;
  hasError: boolean;
  errorMessage: string;
}

const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

/**
 * Translates Supabase Auth redirect errors (from URL hash/query) into clear French.
 */
export function translateRecoveryUrlError(
  errorCode?: string | null,
  errorDescription?: string | null
): string {
  const combined = `${errorCode || ''} ${errorDescription || ''}`
    .replace(/\+/g, ' ')
    .toLowerCase();
  if (
    combined.includes('expired') ||
    combined.includes('otp_expired') ||
    combined.includes('invalid') ||
    combined.includes('access_denied')
  ) {
    return 'Ce lien de réinitialisation a expiré ou n’est plus valide. Demande un nouveau lien.';
  }
  return 'Impossible d’ouvrir le lien de réinitialisation. Demande un nouveau lien.';
}

/**
 * Inspects URL query/hash params to detect a Supabase password recovery link
 * (implicit flow `#type=recovery` or PKCE error redirect).
 */
export function parseRecoveryFromUrl(
  search: string,
  hash: string
): RecoveryUrlState {
  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const cleanHash = hash.startsWith('#') ? hash.slice(1) : hash;

  const searchParams = new URLSearchParams(cleanSearch);
  const hashParams = new URLSearchParams(cleanHash);

  const type = (hashParams.get('type') || searchParams.get('type') || '').toLowerCase();
  const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
  const errorParam = hashParams.get('error') || searchParams.get('error');
  const errorDesc =
    hashParams.get('error_description') || searchParams.get('error_description');

  if (errorCode || errorParam) {
    return {
      isRecovery: false,
      hasError: true,
      errorMessage: translateRecoveryUrlError(errorCode || errorParam, errorDesc),
    };
  }

  return {
    isRecovery: type === 'recovery',
    hasError: false,
    errorMessage: '',
  };
}

/**
 * Validates the new password & confirmation fields before calling Supabase updateUser.
 * Returns a French error message or null if valid.
 */
export function validateNewPassword(
  password: string,
  confirmPassword: string
): string | null {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `Le mot de passe est trop long (maximum ${MAX_PASSWORD_LENGTH} caractères).`;
  }
  if (password !== confirmPassword) {
    return 'Les deux mots de passe ne correspondent pas.';
  }
  return null;
}

/**
 * Returns true if the user landed on a non-recovery route carrying recovery hash/query params.
 */
export function shouldRedirectToRecoveryRoute(
  pathname: string,
  search: string,
  hash: string
): boolean {
  if (pathname === '/reinitialiser-mot-de-passe' || pathname === '/connexion') {
    return false;
  }
  const parsed = parseRecoveryFromUrl(search, hash);
  return parsed.isRecovery || parsed.hasError;
}
