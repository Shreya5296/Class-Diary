import { clearStoredToken } from './identityToken';
import { clearApiCache } from '../api/apiClient';
import { clearAppDataStore } from '../context/AppDataContext';
import { clearRememberedSection, setLoginHash } from './loginRoute';

export function handleSignOut(): void {
  clearStoredToken();
  clearApiCache();
  clearAppDataStore();
  clearRememberedSection();
  setLoginHash();
}
