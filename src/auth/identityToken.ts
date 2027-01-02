/**
 * identityToken: Persistent token & user-snapshot storage backed by localStorage,
 * with session-only storage support when "Keep me signed in" is unchecked.
 * Never embeds default credentials or logs tokens to the console.
 */

export const TOKEN_KEY = 'smd_auth_token';
export const USER_KEY = 'smd_auth_user';
const SESSION_ONLY_KEY = 'smd_auth_session_only';

let inMemoryToken: string | null = null;

function readStorageItem(storage: Storage | undefined, key: string): string | null {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorageItem(storage: Storage | undefined, key: string, value: string): void {
  try {
    if (storage) storage.setItem(key, value);
  } catch {
    // Ignore storage write restriction
  }
}

function removeStorageItem(storage: Storage | undefined, key: string): void {
  try {
    if (storage) storage.removeItem(key);
  } catch {
    // Ignore storage remove restriction
  }
}

function getLocal(): Storage | undefined {
  return typeof localStorage !== 'undefined' ? localStorage : undefined;
}

function getSession(): Storage | undefined {
  return typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;
}

function migrateLegacyKey(key: string): string | null {
  const local = getLocal();
  const session = getSession();
  const existing = readStorageItem(local, key);
  if (existing) return existing;

  const sessionVal = readStorageItem(session, key);
  if (sessionVal) {
    if (readStorageItem(session, SESSION_ONLY_KEY) === '1') {
      return sessionVal;
    }
    writeStorageItem(local, key, sessionVal);
    removeStorageItem(session, key);
    return sessionVal;
  }
  return null;
}

export function isSessionOnlyAuth(): boolean {
  return readStorageItem(getSession(), SESSION_ONLY_KEY) === '1';
}

export function getStoredToken(): string | null {
  const migrated = migrateLegacyKey(TOKEN_KEY);
  if (migrated) {
    inMemoryToken = migrated;
    migrateLegacyKey(USER_KEY);
    return migrated;
  }
  return inMemoryToken;
}

export function storeToken(token: string, persist = true): void {
  inMemoryToken = token;
  const local = getLocal();
  const session = getSession();
  if (persist) {
    removeStorageItem(session, SESSION_ONLY_KEY);
    writeStorageItem(local, TOKEN_KEY, token);
    removeStorageItem(session, TOKEN_KEY);
  } else {
    writeStorageItem(session, SESSION_ONLY_KEY, '1');
    writeStorageItem(session, TOKEN_KEY, token);
    removeStorageItem(local, TOKEN_KEY);
  }
}

export function getStoredUserJson(): string | null {
  return migrateLegacyKey(USER_KEY);
}

export function storeUserJson(userJson: string, persist = true): void {
  const local = getLocal();
  const session = getSession();
  if (persist) {
    writeStorageItem(local, USER_KEY, userJson);
    removeStorageItem(session, USER_KEY);
  } else {
    writeStorageItem(session, SESSION_ONLY_KEY, '1');
    writeStorageItem(session, USER_KEY, userJson);
    removeStorageItem(local, USER_KEY);
  }
}

export function clearStoredToken(): void {
  inMemoryToken = null;
  const local = getLocal();
  const session = getSession();
  removeStorageItem(local, TOKEN_KEY);
  removeStorageItem(local, USER_KEY);
  removeStorageItem(session, TOKEN_KEY);
  removeStorageItem(session, USER_KEY);
  removeStorageItem(session, SESSION_ONLY_KEY);
}
