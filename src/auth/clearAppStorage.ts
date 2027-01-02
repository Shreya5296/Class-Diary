import { clearApiCache } from '../api/apiClient';
import { resetApiCapabilities } from '../api/combinedApi';
import { clearSavedDisplayName } from './userProfileStorage';
import { clearPersistedAppData } from '../context/appDataPersist';
import { clearLibrarySessionCache } from '../domains/library/librarySessionCache';
import { clearPendingPayment } from '../domains/finances/paymentIdempotency';

const EXACT_LOCAL_KEYS = [
  'smd_auth_token',
  'smd_auth_user',
  'smd_admin_display_name',
  'smd_pref_timezone',
  'smd_pref_currency',
  'pd_pending_payments_v1',
  'classdiary_sidebar_collapsed',
];

const EXACT_SESSION_KEYS = [
  'classes_nav_target_v1',
  'ongoing_schedule_job_v1',
  'pd_pending_payments_v1',
  'smd_use_mock_data',
  'smd_auth_token',
  'smd_auth_user',
];

const PREFIX_LOCAL_KEYS = [
  'cd_appdata_',
  'class_diary_library_v1_',
];

const PREFIX_SESSION_KEYS = [
  'cd_appdata_',
  'smd_caps_',
  'renewal_idemp_key_',
];

function removeByExactAndPrefix(
  storage: Storage | undefined,
  exactKeys: string[],
  prefixes: string[]
): void {
  if (!storage) return;
  try {
    for (const k of exactKeys) storage.removeItem(k);
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key && prefixes.some((p) => key.startsWith(p))) {
        storage.removeItem(key);
      }
    }
  } catch { /* ignore storage restrictions */ }
}

/**
 * Clears all app-owned localStorage, sessionStorage, library session cache, and API cache keys on sign-out.
 * Leaves IndexedDB profile avatar intact.
 */
export function clearAppStorage(userEmail?: string | null): void {
  clearApiCache();
  resetApiCapabilities();
  clearSavedDisplayName();
  clearLibrarySessionCache();
  clearPendingPayment();
  if (userEmail) {
    clearPersistedAppData(userEmail);
  }

  const local = typeof localStorage !== 'undefined' ? localStorage : undefined;
  const session = typeof sessionStorage !== 'undefined' ? sessionStorage : undefined;

  removeByExactAndPrefix(local, EXACT_LOCAL_KEYS, PREFIX_LOCAL_KEYS);
  removeByExactAndPrefix(session, EXACT_SESSION_KEYS, PREFIX_SESSION_KEYS);
}
