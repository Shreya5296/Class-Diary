import { ApiNetworkError } from '../api/apiErrors';

export const APP_DATA_MAX_AGE_MS = 5 * 60 * 1000; // 5 minutes
const SCOPE_RETRY_DELAY_MS = 500;

function isTransientNetworkError(err: unknown): boolean {
  if (err instanceof ApiNetworkError) return true;
  const e = err as { name?: string; message?: string } | null;
  if (e?.name === 'ApiNetworkError') return true;
  return /network request failed|failed to fetch/i.test(String(e?.message || ''));
}

interface ScopeRead<T> {
  data: T | null;
  loading: boolean;
  /** True when refreshing in the background while existing data stays visible. */
  updating: boolean;
  error: string | null;
  /** True when the data came from a completed fetch or a bootstrap,
   *  false when it was seeded from the saved (stale) copy. */
  fresh: boolean;
  fetchedAt: number;
}

export interface ScopeFetcher<T> {
  get(token: string | null, force?: boolean): Promise<T | null>;
  /** Executes a custom fetcher (e.g. widened range) while keeping current data visible. */
  runCustom(customFetcher: () => Promise<T>): Promise<T | null>;
  /** Sets data directly. `fresh: true` marks it as just fetched; the
   *  default marks it old so the next get() refreshes in background.
   *  `persistData: false` skips re-saving (used when seeding from the
   *  saved copy, so the saved-at time is not slid forward). */
  set(data: T, fresh?: boolean, persistData?: boolean): void;
  update(updater: (prev: T | null) => T | null): void;
  /** Invalidates: drops data, ignores any in-flight result, stops loading. */
  drop(): void;
  read(): ScopeRead<T>;
  isInFlight(): boolean;
}

/**
 * Single-call fetch-with-cache controller:
 * - Fresh data is returned immediately with zero network calls on navigation.
 * - Seeded (stale) data triggers one background refresh while rendering immediately.
 * - In-flight calls are de-duplicated.
 * - drop() bumps an internal epoch so results from stale requests are ignored.
 */
export function createScopeFetcher<T>(opts: {
  fetcher: (token: string | null) => Promise<T>;
  persist?: (data: T) => void;
}): ScopeFetcher<T> {
  let data: T | null = null;
  let loading = false;
  let updating = false;
  let error: string | null = null;
  let fetchedAt = 0;
  let fresh = false;
  let epoch = 0;
  let inFlight: Promise<T | null> | null = null;

  const exec = (reqEpoch: number, fn: () => Promise<T>, retried = false): Promise<T | null> =>
    fn().then((result) => {
      if (reqEpoch !== epoch) return result; // stale: a drop() happened meanwhile
      data = result;
      error = null;
      fresh = true;
      fetchedAt = Date.now();
      opts.persist?.(result);
      return result;
    }).catch(async (err: unknown) => {
      if (reqEpoch !== epoch) return null;
      if (!retried && isTransientNetworkError(err)) {
        await new Promise((resolve) => setTimeout(resolve, SCOPE_RETRY_DELAY_MS));
        if (reqEpoch !== epoch) return null;
        return exec(reqEpoch, fn, true);
      }
      error = (err as Error)?.message || 'Failed fetch';
      return null;
    });

  return {
    async get(token, force) {
      if (data && !force) {
        if (!fresh && !inFlight) {
          const reqEpoch = epoch;
          updating = true;
          inFlight = exec(reqEpoch, () => opts.fetcher(token)).finally(() => {
            if (reqEpoch === epoch) updating = false;
            inFlight = null;
          });
        }
        return data;
      }
      if (inFlight) return inFlight;
      const reqEpoch = epoch;
      loading = !data;
      updating = Boolean(data);
      error = null;
      inFlight = exec(reqEpoch, () => opts.fetcher(token)).finally(() => {
        if (reqEpoch === epoch) { loading = false; updating = false; }
        inFlight = null;
      });
      return inFlight;
    },
    async runCustom(customFetcher) {
      const reqEpoch = epoch;
      loading = !data;
      updating = Boolean(data);
      error = null;
      const p = exec(reqEpoch, customFetcher).finally(() => {
        if (reqEpoch === epoch) { loading = false; updating = false; }
        if (inFlight === p) inFlight = null;
      });
      inFlight = p;
      return p;
    },
    set(freshData, isFresh = false, persistData = true) {
      data = freshData;
      error = null;
      loading = false;
      updating = false;
      fresh = isFresh;
      fetchedAt = isFresh ? Date.now() : 0;
      if (persistData) opts.persist?.(freshData);
    },
    update(updater) {
      data = updater(data);
    },
    drop() {
      epoch += 1;
      data = null;
      loading = false;
      updating = false;
      error = null;
      fetchedAt = 0;
      fresh = false;
      inFlight = null;
    },
    read() {
      return { data, loading, updating, error, fresh, fetchedAt };
    },
    isInFlight() {
      return inFlight !== null;
    },
  };
}
