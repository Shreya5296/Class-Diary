import { DashboardCombinedData, FinancesCombinedData, fetchDashboardCombined, fetchFinancesCombined } from '../api/combinedApi';
import { savePersistedAppData, loadPersistedAppData, clearPersistedAppData } from './appDataPersist';
import { createScopeFetcher, ScopeFetcher, APP_DATA_MAX_AGE_MS } from './appDataScopeFetcher';

export { APP_DATA_MAX_AGE_MS };

export interface AppDataSnapshot {
  dashboardData: DashboardCombinedData | null;
  financesData: FinancesCombinedData | null;
  dashboardLoading: boolean;
  financesLoading: boolean;
  dashboardError: string | null;
  financesError: string | null;
  /** True when the data came from a completed fetch (not the saved copy). */
  dashboardFresh: boolean;
  financesFresh: boolean;
}

type Listener = (snapshot: AppDataSnapshot) => void;
type Scope = 'dashboard' | 'finances' | 'all';

interface AppDataControllerOptions {
  userKey: () => string; // user email or 'active_user'
  onReset?: () => void; // e.g. resetApiCapabilities
}

/**
 * Framework-agnostic data controller used by the React provider.
 * Owns: 30s age checks for BOTH dashboard and finances, in-flight
 * de-duplication, parallel post-login priming, and sessionStorage
 * stale-while-revalidate persistence.
 */
export class AppDataController {
  private dash: ScopeFetcher<DashboardCombinedData>;
  private fin: ScopeFetcher<FinancesCombinedData>;
  private listeners = new Set<Listener>();
  private userKeyGetter: () => string;
  private onReset?: () => void;

  constructor(opts: AppDataControllerOptions) {
    this.userKeyGetter = opts.userKey;
    this.onReset = opts.onReset;
    this.dash = createScopeFetcher<DashboardCombinedData>({
      fetcher: (token) => fetchDashboardCombined(token),
      persist: (data) => savePersistedAppData(this.userKeyGetter(), 'dashboard', data),
    });
    this.fin = createScopeFetcher<FinancesCombinedData>({
      fetcher: (token) => fetchFinancesCombined(token, this.latestFinParams),
      persist: (data) => savePersistedAppData(this.userKeyGetter(), 'finances', data),
    });
  }

  private latestFinParams: { startDate?: string; endDate?: string } = {};

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => { this.listeners.delete(listener); };
  }

  getSnapshot(): AppDataSnapshot {
    const d = this.dash.read();
    const f = this.fin.read();
    return {
      dashboardData: d.data, financesData: f.data,
      dashboardLoading: d.loading, financesLoading: f.loading,
      dashboardError: d.error, financesError: f.error,
      dashboardFresh: d.fresh, financesFresh: f.fresh,
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((l) => l(snap));
  }

  /** Loads a recent (<30 min) saved copy for this user so pages render
   *  instantly. Saved data is marked old so the first getDashboard /
   *  getFinances call refreshes it in the background. */
  seedFromPersisted(): boolean {
    const key = this.userKeyGetter();
    const dash = loadPersistedAppData<DashboardCombinedData>(key, 'dashboard');
    const fin = loadPersistedAppData<FinancesCombinedData>(key, 'finances');
    if (dash) this.dash.set(dash.data, false, false);
    if (fin) this.fin.set(fin.data, false, false);
    if (dash || fin) this.emit();
    return Boolean(dash || fin);
  }

  getDashboard(token?: string | null, force?: boolean): Promise<DashboardCombinedData | null> {
    const p = this.dash.get(token ?? null, force);
    if (this.dash.read().loading) this.emit();
    return p.finally(() => this.emit());
  }

  getFinances(token?: string | null, params: { startDate?: string; endDate?: string } = {}, force?: boolean): Promise<FinancesCombinedData | null> {
    this.latestFinParams = params || {};
    const p = this.fin.get(token ?? null, force);
    if (this.fin.read().loading) this.emit();
    return p.finally(() => this.emit());
  }

  /** Loads Dashboard right after sign-in. Finances loads lazily when the Finances page opens. */
  primeAfterSignIn(token: string | null): void {
    void this.getDashboard(token);
  }

  invalidate(scope?: Scope): void {
    const key = this.userKeyGetter();
    if (!scope || scope === 'all' || scope === 'dashboard') {
      this.dash.drop();
      clearPersistedAppData(key, 'dashboard');
    }
    if (!scope || scope === 'all' || scope === 'finances') {
      this.fin.drop();
      clearPersistedAppData(key, 'finances');
    }
    this.emit();
  }

  reset(): void {
    this.dash.drop();
    this.fin.drop();
    clearPersistedAppData(this.userKeyGetter());
    this.onReset?.();
    this.emit();
  }

  bootstrapDashboard(data: DashboardCombinedData): void {
    this.dash.set(data, true);
    this.emit();
  }

  updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null): void {
    this.dash.update(updater);
    this.emit();
  }

  updateFinancesCache(updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null): void {
    this.fin.update(updater);
    this.emit();
  }
}
