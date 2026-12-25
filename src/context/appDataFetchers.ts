import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import { ExternalDateRange, PageScope, fetchPageData, rangeCovers, widenExternalRange } from '../api/appCombinedApi';
import { savePersistedAppData, loadPersistedAppData, clearPersistedAppData } from './appDataPersist';
import { createScopeFetcher, ScopeFetcher, APP_DATA_MAX_AGE_MS } from './appDataScopeFetcher';
import { hasActiveUserInteraction, APP_DATA_VISIBILITY_STALE_MS } from './appDataVisibility';
import { deriveFinancesFromApp, readRangeFromData } from './appDataDerive';
export { APP_DATA_MAX_AGE_MS, APP_DATA_VISIBILITY_STALE_MS, deriveFinancesFromApp };

const detectScope = (): PageScope => {
  if (typeof window === 'undefined') return 'dashboard';
  const h = (window.location.hash || '').toLowerCase();
  if (h.startsWith('#calendar')) return 'calendar';
  if (h.startsWith('#students')) return 'students';
  if (h.startsWith('#classes')) return 'classes';
  if (h.startsWith('#finances')) return 'finances';
  return 'dashboard';
};
const mergeSlice = (prev: DashboardCombinedData | null, slice: Partial<DashboardCombinedData>): DashboardCombinedData =>
  ({ ...(prev || {} as DashboardCombinedData), ...slice } as DashboardCombinedData);

export interface AppDataSnapshot {
  dashboardData: DashboardCombinedData | null; financesData: FinancesCombinedData | null;
  dashboardLoading: boolean; financesLoading: boolean;
  dashboardUpdating: boolean;
  dashboardError: string | null; financesError: string | null;
  dashboardFresh: boolean; financesFresh: boolean;
  externalRange: ExternalDateRange | null;
}

type Listener = (snapshot: AppDataSnapshot) => void;
type Scope = 'dashboard' | 'finances' | 'all';
interface AppDataControllerOptions { userKey: () => string; onReset?: () => void; }

/** Per-page stale-while-revalidate loader backed by localStorage snapshots. */
export class AppDataController {
  private app: ScopeFetcher<DashboardCombinedData>;
  private listeners = new Set<Listener>();
  private userKeyGetter: () => string;
  private onReset?: () => void;
  private externalRange: ExternalDateRange | null = null;
  private rangeInFlight: { range: ExternalDateRange; promise: Promise<DashboardCombinedData | null> } | null = null;
  private loadedScopes = new Set<PageScope>();

  constructor(opts: AppDataControllerOptions) {
    this.userKeyGetter = opts.userKey;
    this.onReset = opts.onReset;
    this.app = createScopeFetcher<DashboardCombinedData>({
      fetcher: async (token) => {
        const scope = detectScope();
        const slice = await fetchPageData(scope, token, scope === 'calendar' ? (this.externalRange || undefined) : undefined);
        this.loadedScopes.add(scope);
        savePersistedAppData(this.userKeyGetter(), scope, slice);
        return mergeSlice(this.app.read().data, slice);
      },
      persist: (data) => {
        const r = readRangeFromData(data);
        if (r) this.externalRange = r;
        savePersistedAppData(this.userKeyGetter(), 'app', data);
      },
    });
  }

  subscribe(listener: Listener): () => void { this.listeners.add(listener); listener(this.getSnapshot()); return () => { this.listeners.delete(listener); }; }
  getSnapshot(): AppDataSnapshot {
    const a = this.app.read();
    return { dashboardData: a.data, financesData: deriveFinancesFromApp(a.data), dashboardLoading: a.loading, financesLoading: a.loading, dashboardUpdating: a.updating, dashboardError: a.error, financesError: a.error, dashboardFresh: a.fresh, financesFresh: a.fresh, externalRange: this.externalRange };
  }
  private emit(): void { const s = this.getSnapshot(); this.listeners.forEach((l) => l(s)); }
  seedFromPersisted(): boolean {
    if (this.app.read().fresh && this.app.read().data) return false;
    const uk = this.userKeyGetter();
    const savedApp = loadPersistedAppData<DashboardCombinedData>(uk, 'app');
    const savedScope = loadPersistedAppData<Partial<DashboardCombinedData>>(uk, detectScope());
    if (!savedApp && !savedScope) return false;
    const merged = savedApp && savedScope
      ? (savedScope.savedAt >= savedApp.savedAt ? mergeSlice(savedApp.data, savedScope.data) : savedApp.data)
      : (savedApp?.data || (savedScope!.data as DashboardCombinedData));
    this.externalRange = readRangeFromData(merged);
    this.app.set(merged, false, false);
    this.emit();
    return true;
  }
  getDashboard(token?: string | null, force?: boolean): Promise<DashboardCombinedData | null> {
    const scope = detectScope();
    if (!force && this.app.read().data && !this.loadedScopes.has(scope)) {
      const p = this.app.runCustom(async () => {
        const slice = await fetchPageData(scope, token, scope === 'calendar' ? (this.externalRange || undefined) : undefined);
        this.loadedScopes.add(scope);
        savePersistedAppData(this.userKeyGetter(), scope, slice);
        return mergeSlice(this.app.read().data, slice);
      }).finally(() => this.emit());
      this.emit();
      return p;
    }
    const p = this.app.get(token ?? null, force);
    this.emit();
    return p.finally(() => this.emit());
  }
  async getFinances(token?: string | null, _params: { startDate?: string; endDate?: string } = {}, force?: boolean): Promise<FinancesCombinedData | null> { return deriveFinancesFromApp(await this.getDashboard(token ?? null, force)); }
  refreshAppData(token?: string | null): Promise<DashboardCombinedData | null> { return this.getDashboard(token ?? null, true); }

  ensureExternalRange(from: string, to: string, token?: string | null): Promise<DashboardCombinedData | null> {
    const cur = this.app.read();
    if (!from || !to) return Promise.resolve(cur.data);
    if (cur.data && rangeCovers(this.externalRange, from, to)) return Promise.resolve(cur.data);
    if (!cur.data && this.app.isInFlight()) return this.app.get(token ?? null, false);
    if (this.rangeInFlight && rangeCovers(this.rangeInFlight.range, from, to)) return this.rangeInFlight.promise;
    const nextRange = widenExternalRange(this.externalRange, from, to);
    const p = this.app.runCustom(async () => {
      const slice = await fetchPageData('calendar', token, nextRange);
      this.loadedScopes.add('calendar');
      savePersistedAppData(this.userKeyGetter(), 'calendar', slice);
      return mergeSlice(this.app.read().data, slice);
    }).then((res) => { if (res) this.externalRange = readRangeFromData(res) || nextRange; return res; })
      .finally(() => { if (this.rangeInFlight?.promise === p) this.rangeInFlight = null; this.emit(); });
    this.emit();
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
  invalidate(_scope?: Scope): void { this.app.drop(); this.loadedScopes.clear(); this.externalRange = null; this.rangeInFlight = null; clearPersistedAppData(this.userKeyGetter()); this.emit(); }
  reset(): void { this.invalidate('all'); this.onReset?.(); }
  bootstrapDashboard(data: DashboardCombinedData): void { this.externalRange = readRangeFromData(data); this.app.set(data, true); this.emit(); }
  updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null): void {
    this.app.update((prev) => {
      const next = updater(prev);
      if (next) {
        const r = readRangeFromData(next); if (r) this.externalRange = r;
        const uk = this.userKeyGetter(); savePersistedAppData(uk, 'app', next);
        for (const sc of ['dashboard', 'students', 'calendar', 'classes', 'finances'] as PageScope[]) clearPersistedAppData(uk, sc);
      }
      return next;
    });
    this.emit();
  }
  updateFinancesCache(updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null): void {
    this.updateDashboardCache((prev) => { if (!prev) return null; const nextFin = updater(deriveFinancesFromApp(prev)); return nextFin ? { ...prev, summary: nextFin.summary, payments: nextFin.payments, packages: nextFin.packages } : prev; });
  }
}
