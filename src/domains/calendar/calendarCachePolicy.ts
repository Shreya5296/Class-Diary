import { AppDataContextValue } from '../../context/appDataState';

type CalendarCacheContext = Pick<
  AppDataContextValue,
  'dashboardData' | 'dashboardFresh' | 'dashboardLoading'
> | null;

/**
 * In the single-call architecture, Calendar reads from the shared app store
 * whenever AppDataProvider is mounted. Only falls back to direct fetches in
 * isolated environments without a provider.
 */
export function shouldFetchCalendarData(appData: CalendarCacheContext): boolean {
  return !appData;
}
