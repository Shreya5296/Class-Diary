import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { AuthContext } from '../auth/AuthProvider';
import { prefetchLibraryBootstrap } from '../domains/library/libraryPrefetch';
import { resetApiCapabilities, DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import { AppDataController, AppDataSnapshot, APP_DATA_VISIBILITY_STALE_MS } from './appDataFetchers';
import { AppDataContextValue, AppDataScope, registerAppDataHandlers, clearAppDataStore, invalidateAppData } from './appDataState';

export { clearAppDataStore, invalidateAppData };
export type { AppDataContextValue, AppDataScope, DashboardCombinedData, FinancesCombinedData };
export const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const auth = useContext(AuthContext);
  const currentToken = auth?.token ?? null;
  const currentUserId = auth?.user?.isAdmin
    ? (auth.user.email || (currentToken ? 'active_user' : null))
    : null;

  const userIdRef = useRef<string | null>(currentUserId);
  userIdRef.current = currentUserId;

  const controllerRef = useRef<AppDataController | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = new AppDataController({
      userKey: () => userIdRef.current || 'anon',
      onReset: resetApiCapabilities,
    });
  }
  const controller = controllerRef.current;

  const [state, setState] = useState<AppDataSnapshot>(() => controller.getSnapshot());
  useEffect(() => controller.subscribe(setState), [controller]);

  const tokenRef = useRef<string | null>(currentToken);
  tokenRef.current = currentToken;

  const resetAllData = useCallback(() => {
    controller.reset();
  }, [controller]);

  const primedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentUserId) {
      if (primedForRef.current) {
        resetAllData();
        primedForRef.current = null;
      }
      return;
    }
    if (primedForRef.current === currentUserId) return;
    if (primedForRef.current) resetAllData();
    primedForRef.current = currentUserId;
    controller.seedFromPersisted();
    controller.primeAfterSignIn(currentToken);
  }, [currentUserId, currentToken, controller, resetAllData]);

  useEffect(() => {
    if (!currentUserId || !currentToken || !auth?.user?.isAdmin) return;
    if (!state.dashboardData || state.dashboardLoading) return;
    const timer = setTimeout(() => { void prefetchLibraryBootstrap(currentToken); }, 300);
    return () => clearTimeout(timer);
  }, [currentUserId, currentToken, auth?.user?.isAdmin, state.dashboardData, state.dashboardLoading]);

  useEffect(() => {
    if (!currentUserId || typeof document === 'undefined') return;
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        controller.refreshIfStale(tokenRef.current, APP_DATA_VISIBILITY_STALE_MS);
      }
    };
    const onHash = () => { void controller.getDashboard(tokenRef.current, false); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('hashchange', onHash);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('hashchange', onHash);
    };
  }, [currentUserId, controller]);

  const getDashboard = useCallback(
    (token?: string | null, force?: boolean) => controller.getDashboard(token ?? tokenRef.current, force),
    [controller]);
  const getFinances = useCallback(
    (token?: string | null, params: { startDate?: string; endDate?: string } = {}, force?: boolean) =>
      controller.getFinances(token ?? tokenRef.current, params, force),
    [controller]);
  const refreshAppData = useCallback(
    (token?: string | null) => controller.refreshAppData(token ?? tokenRef.current),
    [controller]);
  const ensureExternalRange = useCallback(
    (from: string, to: string, token?: string | null) => controller.ensureExternalRange(from, to, token ?? tokenRef.current),
    [controller]);
  const invalidate = useCallback((scope?: AppDataScope) => controller.invalidate(scope), [controller]);
  const updateDashboardCache = useCallback(
    (updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) => controller.updateDashboardCache(updater),
    [controller]);
  const updateFinancesCache = useCallback(
    (updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null) => controller.updateFinancesCache(updater),
    [controller]);
  const bootstrapDashboard = useCallback((data: DashboardCombinedData) => controller.bootstrapDashboard(data), [controller]);
  const bootstrapApp = useCallback((data: DashboardCombinedData) => controller.bootstrapDashboard(data), [controller]);

  useEffect(() => registerAppDataHandlers(resetAllData, invalidate, () => refreshAppData(tokenRef.current)), [resetAllData, invalidate, refreshAppData]);

  const contextValue = useMemo<AppDataContextValue>(() => ({
    dashboardData: state.dashboardData, financesData: state.financesData,
    dashboardLoading: state.dashboardLoading, financesLoading: state.financesLoading,
    dashboardUpdating: state.dashboardUpdating,
    dashboardError: state.dashboardError, financesError: state.financesError,
    dashboardFresh: state.dashboardFresh, financesFresh: state.financesFresh,
    externalRange: state.externalRange,
    getDashboard, getFinances, refreshAppData, ensureExternalRange, invalidate, updateDashboardCache, updateFinancesCache, bootstrapDashboard, bootstrapApp,
  }), [state, getDashboard, getFinances, refreshAppData, ensureExternalRange, invalidate, updateDashboardCache, updateFinancesCache, bootstrapDashboard, bootstrapApp]);

  return <AppDataContext.Provider value={contextValue}>{children}</AppDataContext.Provider>;
};

export function useAppData(): AppDataContextValue {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used within an AppDataProvider');
  return ctx;
}

export function useOptionalAppData(): AppDataContextValue | null {
  return useContext(AppDataContext);
}
