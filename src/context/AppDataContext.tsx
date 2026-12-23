import React, { createContext, useContext, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { AuthContext } from '../auth/AuthProvider';
import { resetApiCapabilities } from '../api/combinedApi';
import { DashboardCombinedData, FinancesCombinedData } from '../api/combinedApi';
import { AppDataController, AppDataSnapshot } from './appDataFetchers';
import { AppDataContextValue, AppDataScope, registerAppDataHandlers, clearAppDataStore, invalidateAppData } from './appDataState';

export { clearAppDataStore, invalidateAppData };
export type { AppDataContextValue, AppDataScope, DashboardCombinedData, FinancesCombinedData };
export const AppDataContext = createContext<AppDataContextValue | null>(null);

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const auth = useContext(AuthContext);
  const currentToken = auth?.token ?? null;
  const currentUserId = auth?.user?.email || (currentToken ? 'active_user' : null);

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
    controller.reset(); // clears data, sessionStorage copies and API capabilities
  }, [controller]);

  const primedForRef = useRef<string | null>(null);

  useEffect(() => {
    if (!currentUserId) {
      if (primedForRef.current) {
        resetAllData(); // signed out: drop data and the saved copy
        primedForRef.current = null;
      }
      return;
    }
    if (primedForRef.current === currentUserId) return;
    if (primedForRef.current) resetAllData(); // switched accounts: drop the previous user's data
    primedForRef.current = currentUserId;
    // Fresh sign-in (or page reload with a saved token): load any saved
    // copy first, then fetch Dashboard and Finances in parallel.
    controller.seedFromPersisted();
    controller.primeAfterSignIn(currentToken);
  }, [currentUserId, currentToken, controller, resetAllData]);

  const getDashboard = useCallback(
    (token?: string | null, force?: boolean) => controller.getDashboard(token ?? tokenRef.current, force),
    [controller]);
  const getFinances = useCallback(
    (token?: string | null, params: { startDate?: string; endDate?: string } = {}, force?: boolean) =>
      controller.getFinances(token ?? tokenRef.current, params, force),
    [controller]);
  const invalidate = useCallback((scope?: AppDataScope) => controller.invalidate(scope), [controller]);
  const updateDashboardCache = useCallback(
    (updater: (prev: DashboardCombinedData | null) => DashboardCombinedData | null) => controller.updateDashboardCache(updater),
    [controller]);
  const updateFinancesCache = useCallback(
    (updater: (prev: FinancesCombinedData | null) => FinancesCombinedData | null) => controller.updateFinancesCache(updater),
    [controller]);
  const bootstrapDashboard = useCallback((data: DashboardCombinedData) => controller.bootstrapDashboard(data), [controller]);

  useEffect(() => registerAppDataHandlers(resetAllData, invalidate), [resetAllData, invalidate]);

  const contextValue = useMemo<AppDataContextValue>(() => ({
    dashboardData: state.dashboardData, financesData: state.financesData,
    dashboardLoading: state.dashboardLoading, financesLoading: state.financesLoading,
    dashboardError: state.dashboardError, financesError: state.financesError,
    dashboardFresh: state.dashboardFresh, financesFresh: state.financesFresh,
    getDashboard, getFinances, invalidate, updateDashboardCache, updateFinancesCache, bootstrapDashboard,
  }), [state, getDashboard, getFinances, invalidate, updateDashboardCache, updateFinancesCache, bootstrapDashboard]);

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
