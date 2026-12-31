import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import { ExternalDateRange, PageScope, computeClassesWindowRange, computeDashboardWindowRange, fetchPageData, rangeCovers, widenExternalRange } from '../api/appCombinedApi';
import { savePersistedAppData, clearPersistedAppData } from './appDataPersist';
import { createScopeFetcher, ScopeFetcher, APP_DATA_MAX_AGE_MS } from './appDataScopeFetcher';
import { hasActiveUserInteraction, APP_DATA_VISIBILITY_STALE_MS } from './appDataVisibility';
import { deriveFinancesFromApp, readRangeFromData } from './appDataDerive';
import { FULL_CLASSES_SCOPES, loadMergedPersistedSnapshot, mergeSliceByScope } from './appDataMerge';
import { todayIstIso } from '../lib/dateFormat';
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

const defaultRangeForScope = (scope: PageScope, extRange: ExternalDateRange | null): ExternalDateRange | undefined => {
  if (scope === 'calendar') return extRange || undefined;
  if (scope === 'dashboard') return computeDashboardWindowRange(todayIstIso());
  if (scope === 'classes') return computeClassesWindowRange(todayIstIso());
  return undefined;
};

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
  private hasFullClasses = false;
  private inFlightScope: PageScope | null = null;

  private fetchAndMergeScope(scope: PageScope, token: string | null | undefined, range?: ExternalDateRange): Promise<DashboardCombinedData> {
    this.inFlightScope = scope;
    return fetchPageData(scope, token, range).then((slice) => {
      this.loadedScopes.add(scope); savePersistedAppData(this.userKeyGetter(), scope, slice);
      const { merged, hasFullClasses } = mergeSliceByScope(this.app.read().data, slice, scope, this.hasFullClasses);
      this.hasFullClasses = hasFullClasses;
      if (scope === 'dashboard' || scope === 'students') this.loadedScopes.add('finances');
      if (scope === 'students' && hasFullClasses) this.loadedScopes.add('classes');
      if (scope === 'classes' && hasFullClasses) this.loadedScopes.add('students');
      return merged;
    }).finally(() => { if (this.inFlightScope === scope) this.inFlightScope = null; });
  }

  constructor(opts: AppDataControllerOptions) {
    this.userKeyGetter = opts.userKey; this.onReset = opts.onReset;
    this.app = createScopeFetcher<DashboardCombinedData>({
      fetcher: (token) => { const sc = detectScope(); return this.fetchAndMergeScope(sc, token, defaultRangeForScope(sc, this.externalRange)); },
      persist: (data) => { const r = readRangeFromData(data); if (r) this.externalRange = this.externalRange ? widenExternalRange(this.externalRange, r.from, r.to) : r; savePersistedAppData(this.userKeyGetter(), 'app', data); },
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
    const loaded = loadMergedPersistedSnapshot(this.userKeyGetter(), detectScope());
    if (!loaded) return false;
    this.hasFullClasses = loaded.hasFullClasses;
    this.externalRange = readRangeFromData(loaded.data);
    this.app.set(loaded.data, false, false);
    this.emit();
    return true;
  }
  getDashboard(token?: string | null, force?: boolean): Promise<DashboardCombinedData | null> {
    const scope = detectScope();
    const needFull = FULL_CLASSES_SCOPES.has(scope) && !this.hasFullClasses;
    const wrongInFlight = this.app.isInFlight() && this.inFlightScope !== scope && needFull;
    if (wrongInFlight || (!force && this.app.read().data && !this.loadedScopes.has(scope))) {
      const p = this.app.runCustom(() => this.fetchAndMergeScope(scope, token, defaultRangeForScope(scope, this.externalRange))).finally(() => this.emit());
      this.emit(); return p;
    }
    const p = this.app.get(token ?? null, force);
    this.emit();
    return p.finally(() => this.emit());
  }
  async getFinances(token?: string | null, _params: { startDate?: string; endDate?: string } = {}, force?: boolean): Promise<FinancesCombinedData | null> { return deriveFinancesFromApp(await this.getDashboard(token ?? null, force)); }
  refreshAppData(token?: string | null): Promise<DashboardCombinedData | null> { return this.getDashboard(token ?? null, true); }
  async ensureExternalRange(from: string, to: string, token?: string | null): Promise<DashboardCombinedData | null> {
    if (!from || !to) return this.app.read().data;
    if (!this.app.read().data && this.app.isInFlight()) await this.app.get(token ?? null, false);
    const cur = this.app.read();
    if (cur.data && rangeCovers(this.externalRange, from, to)) return cur.data;
    if (this.rangeInFlight && rangeCovers(this.rangeInFlight.range, from, to)) return this.rangeInFlight.promise;
    const nextRange = widenExternalRange(this.externalRange, from, to);
    const p = this.app.runCustom(async () => {
      const slice = await fetchPageData('calendar', token, nextRange);
      this.loadedScopes.add('calendar'); savePersistedAppData(this.userKeyGetter(), 'calendar', slice);
      return mergeSliceByScope(this.app.read().data, slice, 'calendar', this.hasFullClasses).merged;
    }).then((res) => { if (res) this.externalRange = readRangeFromData(res) || nextRange; return res; })
      .finally(() => { if (this.rangeInFlight?.promise === p) this.rangeInFlight = null; this.emit(); });
    this.emit(); this.rangeInFlight = { range: nextRange, promise: p };
    return p;
  }
  refreshIfStale(token?: string | null, maxAgeMs = APP_DATA_VISIBILITY_STALE_MS): void {
    const cur = this.app.read();
    if (!cur.data || this.app.isInFlight() || hasActiveUserInteraction()) return;
    if (cur.fetchedAt > 0 && Date.now() - cur.fetchedAt <= maxAgeMs) return;
    void this.getDashboard(token ?? null, true);
  }
  primeAfterSignIn(token: string | null): void { void this.getDashboard(token); }
  invalidate(_scope?: Scope): void { this.app.drop(); this.loadedScopes.clear(); this.hasFullClasses = false; this.inFlightScope = null; this.externalRange = null; this.rangeInFlight = null; clearPersistedAppData(this.userKeyGetter()); this.emit(); }
  reset(): void { this.invalidate('all'); this.onReset?.(); }
  bootstrapDashboard(data: DashboardCombinedData): void { this.externalRange = readRangeFromData(data); this.app.set(data, true); this.emit(); }
  updateDashboardCache(updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null): void {
    this.app.update((prev) => {
      const next = updater(prev);
      if (next) {
        const r = readRangeFromData(next); if (r) this.externalRange = r;
        const uk = this.userKeyGetter(); savePersistedAppData(uk, 'app', next);
        if (this.hasFullClasses) {
          savePersistedAppData(uk, 'classes', { students: next.students, packages: next.packages, schedules: next.schedules, classes: next.classes });
        }
        for (const sc of (this.hasFullClasses ? ['dashboard', 'calendar', 'finances', 'students'] : ['dashboard', 'calendar', 'finances', 'students', 'classes']) as PageScope[]) clearPersistedAppData(uk, sc);
      }
      return next;
    });
    this.emit();
  }
  updateFinancesCache(updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null): void {
    this.updateDashboardCache((prev) => { if (!prev) return null; const nextFin = updater(deriveFinancesFromApp(prev)); return nextFin ? { ...prev, summary: nextFin.summary, payments: nextFin.payments, packages: nextFin.packages } : prev; });
  }
}
