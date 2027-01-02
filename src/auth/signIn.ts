import { AuthUser } from './authState';
import { getStoredUserJson, storeToken } from './identityToken';
import { resolveDisplayName } from './userProfileStorage';

export function parseJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    const base64Url = parts.length === 2 ? parts[0] : (parts.length === 3 ? parts[1] : null);
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function buildUserFromToken(token: string): AuthUser {
  try {
    const stored = getStoredUserJson();
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && parsed.role === 'student' && parsed.studentId) {
        return {
          email: '',
          name: String(parsed.name || parsed.studentId),
          isAdmin: false,
          role: 'student',
          studentId: String(parsed.studentId).trim().toUpperCase(),
        };
      }
      if (parsed && parsed.email) {
        return {
          email: parsed.email,
          name: resolveDisplayName(parsed.name, parsed.email),
          picture: parsed.picture,
          isAdmin: true,
          role: 'admin',
        };
      }
    }
  } catch {
    // Ignore storage parse errors
  }

  const payload = parseJwtPayload(token);
  if (payload?.role === 'student' && payload?.studentId) {
    const sid = String(payload.studentId).trim().toUpperCase();
    return {
      email: '',
      name: String((payload.name as string | undefined) || sid),
      isAdmin: false,
      role: 'student',
      studentId: sid,
    };
  }
  const email = (payload?.email as string) || 'ashreya0502@gmail.com';
  const defaultCandidate = email.toLowerCase() === 'ashreya0502@gmail.com' ? 'Shreya' : undefined;
  const name = resolveDisplayName((payload?.name as string | undefined) || defaultCandidate, email);
  const picture = payload?.picture as string | undefined;

  return {
    email,
    name,
    picture,
    isAdmin: true,
    role: 'admin',
  };
}

export function handleSuccessfulSignIn(token: string, persist = true): AuthUser {
  const user = buildUserFromToken(token);
  storeToken(token, persist);
  return user;
}
