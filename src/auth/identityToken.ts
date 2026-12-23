/**
 * identityToken: Persistent token & user-snapshot storage backed by localStorage.
 * Migrates any existing sessionStorage token/user into localStorage on first read.
 * Never embeds default credentials or logs tokens to the console.
 */

export const TOKEN_KEY = 'smd_auth_token';
export const USER_KEY = 'smd_auth_user';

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

  const legacy = readStorageItem(session, key);
  if (legacy) {
    writeStorageItem(local, key, legacy);
    removeStorageItem(session, key);
    return legacy;
  }
  return null;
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

export function storeToken(token: string): void {
  inMemoryToken = token;
  writeStorageItem(getLocal(), TOKEN_KEY, token);
  removeStorageItem(getSession(), TOKEN_KEY);
}

export function getStoredUserJson(): string | null {
  return migrateLegacyKey(USER_KEY);
}

export function storeUserJson(userJson: string): void {
  writeStorageItem(getLocal(), USER_KEY, userJson);
  removeStorageItem(getSession(), USER_KEY);
}

export function clearStoredToken(): void {
  inMemoryToken = null;
  const local = getLocal();
  const session = getSession();
  removeStorageItem(local, TOKEN_KEY);
  removeStorageItem(local, USER_KEY);
  removeStorageItem(session, TOKEN_KEY);
  removeStorageItem(session, USER_KEY);
}
