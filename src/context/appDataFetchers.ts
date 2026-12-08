import { DashboardCombinedData, FinancesCombinedData, fetchDashboardCombined, fetchFinancesCombined } from '../api/combinedApi';
import { AppDataPersistScope, savePersistedAppData, loadPersistedAppData, clearPersistedAppData } from './appDataPersist';

export const APP_DATA_MAX_AGE_MS = 30000; // 30 seconds

export interface AppDataSnapshot {
  dashboardData: DashboardCombinedData | null;
  financesData: FinancesCombinedData | null;
  dashboardLoading: boolean;
  financesLoading: boolean;
  dashboardError: string | null;
  financesError: string | null;
}

type Listener = (snapshot: AppDataSnapshot) => void;

export interface AppDataControllerOptions {
  userKey: () => string; // user email or 'active_user'
  onReset?: () => void; // e.g. resetApiCapabilities
}

/**
 * Framework-agnostic data controller shared by the React provider.
 * Owns: 30s age checks for BOTH dashboard and finances, in-flight
 * de-duplication, parallel post-login priming, and sessionStorage
 * stale-while-revalidate persistence.
 */
export class AppDataController {
  private snapshot: AppDataSnapshot = {
    dashboardData: null, financesData: null,
    dashboardLoading: false, financesLoading: false,
    dashboardError: null, financesError: null,
  };
  private dashFetchedAt = 0;
  private finFetchedAt = 0;
  private dashInFlight: Promise<DashboardCombinedData | null> | null = null;
  private finInFlight: Promise<FinancesCombinedData | null> | null = null;
  private epoch = 0;
  private listeners = new Set<Listener>();
  private userKeyGetter: () => string;
  private onReset?: () => void;

  constructor(opts: AppDataControllerOptions) {
    this.userKeyGetter = opts.userKey;
    this.onReset = opts.onReset;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  getSnapshot(): AppDataSnapshot { return this.snapshot; }

  private emit(patch: Partial<AppDataSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l(this.snapshot));
  }

  private persist(scope: AppDataPersistScope, data: DashboardCombinedData | FinancesCombinedData | null): void {
    if (data) savePersistedAppData(this.userKeyGetter(), scope, data);
  }

  /** Loads a recent (<30 min) saved copy for this user so pages render
   *  instantly. Saved data is marked old (fetchedAt = 0) so the first
   *  getDashboard/getFinances call refreshes it in the background. */
  seedFromPersisted(): boolean {
    const key = this.userKeyGetter();
    if (!key) return false;
    const dash = loadPersistedAppData<DashboardCombinedData>(key, 'dashboard');
    const fin = loadPersistedAppData<FinancesCombinedData>(key, 'finances');
    let seeded = false;
    if (dash) { this.emit({ dashboardData: dash.data }); this.dashFetchedAt = 0; seeded = true; }
    if (fin) { this.emit({ financesData: fin.data }); this.finFetchedAt = 0; seeded = true; }
    return seeded;
  }

  async getDashboard(token?: string | null, force?: boolean): Promise<DashboardCombinedData | null> {
    const reqEpoch = this.epoch;
    if (this.snapshot.dashboardData && !force) {
      if (Date.now() - this.dashFetchedAt > APP_DATA_MAX_AGE_MS && !this.dashInFlight) {
        this.dashInFlight = fetchDashboardCombined(token).then((fresh) => {
          if (this.epoch !== reqEpoch) return fresh;
          this.emit({ dashboardData: fresh, dashboardError: null });
          this.dashFetchedAt = Date.now();
          this.persist('dashboard', fresh);
          return fresh;
        }).catch(() => null).finally(() => { this.dashInFlight = null; });
      }
      return this.snapshot.dashboardData;
    }
    if (this.dashInFlight) return this.dashInFlight;
    this.emit({ dashboardLoading: true, dashboardError: null });
    this.dashInFlight = fetchDashboardCombined(token).then((data) => {
      if (this.epoch !== reqEpoch) return data;
      this.emit({ dashboardData: data, dashboardError: null });
      this.dashFetchedAt = Date.now();
      this.persist('dashboard', data);
      return data;
    }).catch((err: unknown) => {
      if (this.epoch === reqEpoch) this.emit({ dashboardError: (err as Error)?.message || 'Failed fetch' });
      return null;
    }).finally(() => {
      if (this.epoch === reqEpoch) this.emit({ dashboardLoading: false });
      this.dashInFlight = null;
    });
    return this.dashInFlight;
  }

  async getFinances(token?: string | null, _params: { startDate?: string; endDate?: string } = {}, force?: boolean): Promise<FinancesCombinedData | null> {
    const reqEpoch = this.epoch;
    if (this.snapshot.financesData && !force) {
      if (Date.now() - this.finFetchedAt > APP_DATA_MAX_AGE_MS && !this.finInFlight) {
        this.finInFlight = fetchFinancesCombined(token, _params).then((fresh) => {
          if (this.epoch !== reqEpoch) return fresh;
          this.emit({ financesData: fresh, financesError: null });
          this.finFetchedAt = Date.now();
          this.persist('finances', fresh);
          return fresh;
        }).catch(() => null).finally(() => { this.finInFlight = null; });
      }
      return this.snapshot.financesData;
    }
    if (this.finInFlight) return this.finInFlight;
    this.emit({ financesLoading: true, financesError: null });
    this.finInFlight = fetchFinancesCombined(token, _params).then((data) => {
      if (this.epoch !== reqEpoch) return data;
      this.emit({ financesData: data, financesError: null });
      this.finFetchedAt = Date.now();
      this.persist('finances', data);
      return data;
    }).catch((err: unknown) => {
      if (this.epoch === reqEpoch) this.emit({ financesError: (err as Error)?.message || 'Failed fetch' });
      return null;
    }).finally(() => {
      if (this.epoch === reqEpoch) this.emit({ financesLoading: false });
      this.finInFlight = null;
    });
    return this.finInFlight;
  }

  /** Loads Dashboard and Finances together right after sign-in. Both
   *  de-duplicate, so later page opens reuse these calls. */
  primeAfterSignIn(token: string | null): void {
    void this.getDashboard(token);
    void this.getFinances(token);
  }

  invalidate(scope?: 'dashboard' | 'finances' | 'all'): void {
    const key = this.userKeyGetter();
    if (!scope || scope === 'all' || scope === 'dashboard') {
      this.emit({ dashboardData: null });
      this.dashFetchedAt = 0;
      clearPersistedAppData(key, 'dashboard');
    }
    if (!scope || scope === 'all' || scope === 'finances') {
      this.emit({ financesData: null });
      this.finFetchedAt = 0;
      clearPersistedAppData(key, 'finances');
    }
  }

  reset(): void {
    this.epoch += 1;
    this.dashInFlight = null;
    this.finInFlight = null;
    this.dashFetchedAt = 0;
    this.finFetchedAt = 0;
    clearPersistedAppData(this.userKeyGetter());
    this.onReset?.();
    this.emit({
      dashboardData: null, financesData: null,
      dashboardLoading: false, financesLoading: false,
      dashboardError: null, financesError: null,
    });
  }

  bootstrapDashboard(data: DashboardCombinedData): void {
    this.emit({ dashboardData: data, dashboardError: null, dashboardLoading: false });
    this.dashFetchedAt = Date.now();
    this.persist('dashboard', data);
  }

  updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null): void {
    this.emit({ dashboardData: updater(this.snapshot.dashboardData) });
  }
}
