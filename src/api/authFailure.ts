/**
 * authFailure: Detects authentication / invalid-key errors returned by
 * non-login backend operations and notifies listeners so stale stored
 * credentials can be cleared immediately without retry loops.
 */

type AuthFailureListener = (message?: string) => void;

const AUTH_ERROR_CODES = new Set([
  'UNAUTHORIZED',
  'UNAUTHENTICATED',
  'INVALID_TOKEN',
  'INVALID_KEY',
  'TOKEN_EXPIRED',
  'SESSION_EXPIRED',
  'AUTH_ERROR',
]);

const AUTH_ERROR_MESSAGE_RE =
  /\b(invalid (?:access |administrator )?key|invalid token|token (?:has )?expired|missing session token|missing identity token|unauthorized)\b/i;

const authFailureListeners = new Set<AuthFailureListener>();

export function isLoginOperation(operation: string): boolean {
  return operation === 'auth.login' || operation === 'auth.loginWithDashboard';
}

export function isAuthApiError(code?: string | null, message?: string | null): boolean {
  const normalizedCode = (code || '').trim().toUpperCase();
  if (normalizedCode === 'CONFIGURATION_ERROR') return false;
  if (AUTH_ERROR_CODES.has(normalizedCode)) return true;
  return Boolean(message && AUTH_ERROR_MESSAGE_RE.test(message));
}

export function shouldTriggerAuthFailure(
  operation: string,
  code?: string | null,
  message?: string | null
): boolean {
  return !isLoginOperation(operation) && isAuthApiError(code, message);
}

export function onAuthFailure(listener: AuthFailureListener): () => void {
  authFailureListeners.add(listener);
  return () => {
    authFailureListeners.delete(listener);
  };
}

export function notifyAuthFailure(message?: string): void {
  authFailureListeners.forEach((listener) => listener(message));
}
