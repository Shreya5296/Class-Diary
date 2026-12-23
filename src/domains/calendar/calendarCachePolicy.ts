import { AppDataContextValue } from '../../context/appDataState';

type CalendarCacheContext = Pick<
  AppDataContextValue,
  'dashboardData' | 'dashboardFresh' | 'dashboardLoading'
> | null;

/**
 * Returns true when the Calendar page should fetch classes, schedules, students,
 * and packages from the backend. Skips network calls when fresh dashboard cache
 * is already available or while the initial dashboard fetch is in flight.
 */
export function shouldFetchCalendarData(appData: CalendarCacheContext): boolean {
  if (appData?.dashboardData && appData.dashboardFresh) return false;
  if (!appData?.dashboardData && appData?.dashboardLoading) return false;
  return true;
}
