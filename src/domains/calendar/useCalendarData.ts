import { useState, useEffect, useCallback } from 'react';
import { fetchClasses } from '../classes/classApi';
import { fetchSchedules, WeeklyScheduleEntry } from '../classes/scheduleApi';
import { fetchStudents } from '../students/studentApi';
import { fetchPackages } from '../packages/packageApi';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { AppDataContextValue } from '../../context/appDataState';

export function useCalendarData(token: string | null | undefined, appData: AppDataContextValue | null) {
  const cachedDash = appData?.dashboardData;
  const [localClasses, setLocalClasses] = useState<ClassSession[]>([]);
  const [localSchedules, setLocalSchedules] = useState<WeeklyScheduleEntry[]>([]);
  const [localStudents, setLocalStudents] = useState<Student[]>([]);
  const [localPackages, setLocalPackages] = useState<Package[]>([]);
  const [localLoading, setLocalLoading] = useState(() => !appData);
  const [localError, setLocalError] = useState<string | null>(null);

  const loadFallback = useCallback(async () => {
    setLocalLoading(true);
    setLocalError(null);
    try {
      const [cls, scheds, stuList, pkgs] = await Promise.all([
        fetchClasses(undefined, token).catch(() => []),
        fetchSchedules(undefined, token).catch(() => []),
        fetchStudents({}, token).catch(() => []),
        fetchPackages(undefined, token).catch(() => []),
      ]);
      setLocalClasses(cls);
      setLocalSchedules(scheds);
      setLocalStudents(stuList);
      setLocalPackages(pkgs);
    } catch (err: unknown) {
      setLocalError((err as Error).message || 'Failed to load calendar data');
    } finally {
      setLocalLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!appData) void loadFallback();
  }, [appData, loadFallback]);

  const loadCalendarData = useCallback(async (force = false) => {
    if (appData) {
      if (force) {
        if (appData.refreshAppData) await appData.refreshAppData(token);
        else await appData.getDashboard(token, true);
      }
      return;
    }
    await loadFallback();
  }, [appData, token, loadFallback]);

  if (appData) {
    return {
      classes: cachedDash?.classes || [],
      schedules: cachedDash?.schedules || [],
      students: cachedDash?.students || [],
      packages: cachedDash?.packages || [],
      loading: !cachedDash && !appData.dashboardError,
      error: appData.dashboardError,
      loadCalendarData,
    };
  }

  return {
    classes: localClasses,
    schedules: localSchedules,
    students: localStudents,
    packages: localPackages,
    loading: localLoading,
    error: localError,
    loadCalendarData,
  };
}
