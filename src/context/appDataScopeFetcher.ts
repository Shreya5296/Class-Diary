export const APP_DATA_MAX_AGE_MS = 30000; // 30 seconds

export interface ScopeRead<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** True when the data came from a completed fetch or a bootstrap,
   *  false when it was seeded from the saved (stale) copy. */
  fresh: boolean;
}

export interface ScopeFetcher<T> {
  get(token: string | null, force?: boolean): Promise<T | null>;
  /** Sets data directly. `fresh: true` marks it as just fetched; the
   *  default marks it old so the next get() refreshes in background.
   *  `persistData: false` skips re-saving (used when seeding from the
   *  saved copy, so the saved-at time is not slid forward). */
  set(data: T, fresh?: boolean, persistData?: boolean): void;
  update(updater: (prev: T | null) => T | null): void;
  /** Invalidates: drops data, ignores any in-flight result, stops loading. */
  drop(): void;
  read(): ScopeRead<T>;
}

/**
 * Generic fetch-with-cache for one data scope (dashboard or finances):
 * - 30 second age check: younger data is returned with no network call;
 *   older data is refreshed in the background.
 * - In-flight calls are de-duplicated.
 * - drop() bumps an internal epoch so results from stale requests are
 *   ignored (used on reset / account switch).
 */
export function createScopeFetcher<T>(opts: {
  fetcher: (token: string | null) => Promise<T>;
  persist?: (data: T) => void;
}): ScopeFetcher<T> {
  let data: T | null = null;
  let loading = false;
  let error: string | null = null;
  let fetchedAt = 0;
  let fresh = false;
  let epoch = 0;
  let inFlight: Promise<T | null> | null = null;

  const run = (reqEpoch: number, token: string | null): Promise<T | null> =>
    opts.fetcher(token).then((result) => {
      if (reqEpoch !== epoch) return result; // stale: a drop() happened meanwhile
      data = result;
      error = null;
      fresh = true;
      fetchedAt = Date.now();
      opts.persist?.(result);
      return result;
    }).catch((err: unknown) => {
      if (reqEpoch === epoch) error = (err as Error)?.message || 'Failed fetch';
      return null;
    });

  return {
    async get(token, force) {
      if (data && !force) {
        if (Date.now() - fetchedAt > APP_DATA_MAX_AGE_MS && !inFlight) {
          const reqEpoch = epoch;
          inFlight = run(reqEpoch, token).finally(() => { inFlight = null; });
        }
        return data;
      }
      if (inFlight) return inFlight;
      const reqEpoch = epoch;
      loading = true;
      error = null;
      inFlight = run(reqEpoch, token).finally(() => {
        if (reqEpoch === epoch) loading = false;
        inFlight = null;
      });
      return inFlight;
    },
    set(freshData, isFresh = false, persistData = true) {
      data = freshData;
      error = null;
      loading = false;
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
      error = null;
      fetchedAt = 0;
      fresh = false;
      inFlight = null;
    },
    read() {
      return { data, loading, error, fresh };
    },
  };
}
