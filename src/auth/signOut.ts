import { clearStoredToken, getStoredUserJson } from './identityToken';
import { clearAppDataStore } from '../context/AppDataContext';
import { clearRememberedSection, setLoginHash } from './loginRoute';
import { clearAppStorage } from './clearAppStorage';

export function handleSignOut(): void {
  let userEmail: string | null = null;
  try {
    const raw = getStoredUserJson();
    if (raw) userEmail = JSON.parse(raw)?.email || null;
  } catch { /* ignore */ }
  clearStoredToken();
  clearAppStorage(userEmail);
  clearAppDataStore();
  clearRememberedSection();
  setLoginHash();
}
