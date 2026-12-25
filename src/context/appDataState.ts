import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import type { ExternalDateRange } from '../api/appCombinedApi';

export type AppDataScope = 'dashboard' | 'finances' | 'all';

export interface AppDataContextValue {
  dashboardData: DashboardCombinedData | null;
  financesData: FinancesCombinedData | null;
  dashboardLoading: boolean;
  financesLoading: boolean;
  /** True when refreshing in the background while a snapshot is already shown. */
  dashboardUpdating?: boolean;
  dashboardError: string | null;
  financesError: string | null;
  /** True when the data came from a completed fetch (not the saved copy). */
  dashboardFresh?: boolean;
  financesFresh?: boolean;
  /** Padded external calendar date range currently stored. */
  externalRange?: ExternalDateRange | null;
  getDashboard: (token?: string | null, force?: boolean) => Promise<DashboardCombinedData | null>;
  getFinances: (token?: string | null, params?: { startDate?: string; endDate?: string }, force?: boolean) => Promise<FinancesCombinedData | null>;
  refreshAppData?: (token?: string | null) => Promise<DashboardCombinedData | null>;
  ensureExternalRange?: (from: string, to: string, token?: string | null) => Promise<DashboardCombinedData | null>;
  invalidate: (scope?: AppDataScope) => void;
  updateDashboardCache: (updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) => void;
  updateFinancesCache?: (updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null) => void;
  bootstrapDashboard: (data: DashboardCombinedData) => void;
  bootstrapApp?: (data: DashboardCombinedData) => void;
}

let clearFn: (() => void) | null = null;
let invalidateFn: ((scope?: AppDataScope) => void) | null = null;
let refreshFn: (() => Promise<unknown>) | null = null;

export function registerAppDataHandlers(
  onClear: () => void,
  onInvalidate: (scope?: AppDataScope) => void,
  onRefresh?: () => Promise<unknown>
): () => void {
  clearFn = onClear;
  invalidateFn = onInvalidate;
  refreshFn = onRefresh || null;
  return () => {
    clearFn = null;
    invalidateFn = null;
    refreshFn = null;
  };
}

export function clearAppDataStore(): void {
  if (clearFn) clearFn();
}

export function invalidateAppData(scope?: AppDataScope): void {
  if (invalidateFn) invalidateFn(scope);
}

export function refreshAppDataStore(): Promise<unknown> | void {
  if (refreshFn) return refreshFn();
}
