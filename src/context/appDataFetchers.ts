import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import { ExternalDateRange, fetchAppCombined, rangeCovers, widenExternalRange } from '../api/appCombinedApi';
import { savePersistedAppData, loadPersistedAppData, clearPersistedAppData } from './appDataPersist';
import { createScopeFetcher, ScopeFetcher, APP_DATA_MAX_AGE_MS } from './appDataScopeFetcher';
import { hasActiveUserInteraction, APP_DATA_VISIBILITY_STALE_MS } from './appDataVisibility';
import { deriveFinancesFromApp, readRangeFromData } from './appDataDerive';

export { APP_DATA_MAX_AGE_MS, APP_DATA_VISIBILITY_STALE_MS, deriveFinancesFromApp };

export interface AppDataSnapshot {
  dashboardData: DashboardCombinedData | null;
  financesData: FinancesCombinedData | null;
  dashboardLoading: boolean;
  financesLoading: boolean;
  dashboardError: string | null;
  financesError: string | null;
  dashboardFresh: boolean;
  financesFresh: boolean;
  externalRange: ExternalDateRange | null;
}

type Listener = (snapshot: AppDataSnapshot) => void;
type Scope = 'dashboard' | 'finances' | 'all';

interface AppDataControllerOptions {
  userKey: () => string;
  onReset?: () => void;
}

/** Single-call whole-app data controller for `app.combined`. */
export class AppDataController {
  private app: ScopeFetcher<DashboardCombinedData>;
  private listeners = new Set<Listener>();
  private userKeyGetter: () => string;
  private onReset?: () => void;
  private externalRange: ExternalDateRange | null = null;
  private rangeInFlight: { range: ExternalDateRange; promise: Promise<DashboardCombinedData | null> } | null = null;

  constructor(opts: AppDataControllerOptions) {
    this.userKeyGetter = opts.userKey;
    this.onReset = opts.onReset;
    this.app = createScopeFetcher<DashboardCombinedData>({
      fetcher: (token) => fetchAppCombined(token, this.externalRange || undefined),
      persist: (data) => {
        const returnedRange = readRangeFromData(data);
        if (returnedRange) this.externalRange = returnedRange;
        savePersistedAppData(this.userKeyGetter(), 'app', data);
      },
    });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => { this.listeners.delete(listener); };
  }

  getSnapshot(): AppDataSnapshot {
    const a = this.app.read();
    return {
      dashboardData: a.data, financesData: deriveFinancesFromApp(a.data),
      dashboardLoading: a.loading, financesLoading: a.loading,
      dashboardError: a.error, financesError: a.error,
      dashboardFresh: a.fresh, financesFresh: a.fresh,
      externalRange: this.externalRange,
    };
  }

  private emit(): void { const s = this.getSnapshot(); this.listeners.forEach((l) => l(s)); }
  seedFromPersisted(): boolean {
    if (this.app.read().fresh && this.app.read().data) return false;
    const saved = loadPersistedAppData<DashboardCombinedData>(this.userKeyGetter(), 'app');
    if (!saved) return false;
    this.externalRange = readRangeFromData(saved.data);
    this.app.set(saved.data, false, false);
    this.emit();
    return true;
  }
  getDashboard(token?: string | null, force?: boolean): Promise<DashboardCombinedData | null> {
    const p = this.app.get(token ?? null, force);
    if (this.app.read().loading) this.emit();
    return p.finally(() => this.emit());
  }
  async getFinances(token?: string | null, _params: { startDate?: string; endDate?: string } = {}, force?: boolean): Promise<FinancesCombinedData | null> {
    return deriveFinancesFromApp(await this.getDashboard(token ?? null, force));
  }
  refreshAppData(token?: string | null): Promise<DashboardCombinedData | null> { return this.getDashboard(token ?? null, true); }

  ensureExternalRange(from: string, to: string, token?: string | null): Promise<DashboardCombinedData | null> {
    const cur = this.app.read();
    if (!from || !to) return Promise.resolve(cur.data);
    if (cur.data && rangeCovers(this.externalRange, from, to)) return Promise.resolve(cur.data);
    if (!cur.data && this.app.isInFlight()) return this.app.get(token ?? null, false);
    if (this.rangeInFlight && rangeCovers(this.rangeInFlight.range, from, to)) return this.rangeInFlight.promise;
    const nextRange = widenExternalRange(this.externalRange, from, to);
    const p = this.app.runCustom(() => fetchAppCombined(token ?? null, nextRange)).then((res) => {
      if (res) this.externalRange = readRangeFromData(res) || nextRange;
      return res;
    }).finally(() => {
      if (this.rangeInFlight?.promise === p) this.rangeInFlight = null;
      this.emit();
    });
    this.rangeInFlight = { range: nextRange, promise: p };
    return p;
  }

  refreshIfStale(token?: string | null, maxAgeMs = APP_DATA_VISIBILITY_STALE_MS): void {
    const cur = this.app.read();
    if (!cur.data || this.app.isInFlight() || hasActiveUserInteraction()) return;
    if (cur.fetchedAt > 0 && Date.now() - cur.fetchedAt <= maxAgeMs) return;
    void this.getDashboard(token ?? null, true);
  }

  primeAfterSignIn(token: string | null): void { void this.getDashboard(token); }

  invalidate(_scope?: Scope): void {
    this.app.drop(); this.externalRange = null; this.rangeInFlight = null;
    clearPersistedAppData(this.userKeyGetter()); this.emit();
  }
  reset(): void { this.invalidate('all'); this.onReset?.(); }
  bootstrapDashboard(data: DashboardCombinedData): void {
    this.externalRange = readRangeFromData(data); this.app.set(data, true); this.emit();
  }

  updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null): void {
    this.app.update((prev) => {
      const next = updater(prev);
      if (next) {
        const r = readRangeFromData(next);
        if (r) this.externalRange = r;
        savePersistedAppData(this.userKeyGetter(), 'app', next);
      }
      return next;
    });
    this.emit();
  }

  updateFinancesCache(updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null): void {
    this.updateDashboardCache((prev) => {
      if (!prev) return null;
      const nextFin = updater(deriveFinancesFromApp(prev));
      return nextFin ? { ...prev, summary: nextFin.summary, payments: nextFin.payments, packages: nextFin.packages } : prev;
    });
  }
}
