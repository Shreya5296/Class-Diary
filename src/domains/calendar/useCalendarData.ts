import { useState, useEffect, useCallback } from 'react';
import { fetchClasses } from '../classes/classApi';
import { fetchSchedules, WeeklyScheduleEntry } from '../classes/scheduleApi';
import { fetchStudents } from '../students/studentApi';
import { fetchPackages } from '../packages/packageApi';
import { ClassSession } from '../classes/classTypes';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { AppDataContextValue } from '../../context/appDataState';
import { shouldFetchCalendarData } from './calendarCachePolicy';

export function useCalendarData(token: string | null | undefined, appData: AppDataContextValue | null) {
  const cachedDash = appData?.dashboardData;
  const [classes, setClasses] = useState<ClassSession[]>(() => cachedDash?.classes || []);
  const [schedules, setSchedules] = useState<WeeklyScheduleEntry[]>(() => cachedDash?.schedules || []);
  const [students, setStudents] = useState<Student[]>(() => cachedDash?.students || []);
  const [packages, setPackages] = useState<Package[]>(() => cachedDash?.packages || []);
  const [loading, setLoading] = useState(() => !cachedDash?.classes?.length);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!cachedDash) return;
    setClasses(cachedDash.classes || []);
    setSchedules(cachedDash.schedules || []);
    setStudents(cachedDash.students || []);
    setPackages(cachedDash.packages || []);
    setLoading(false);
  }, [cachedDash]);

  const loadCalendarData = useCallback(async (force = false) => {
    if (!force && !shouldFetchCalendarData(appData)) return;
    if (!classes.length) setLoading(true);
    setError(null);
    try {
      const [cls, scheds, stuList, pkgs] = await Promise.all([
        fetchClasses(undefined, token).catch(() => []), fetchSchedules(undefined, token).catch(() => []),
        fetchStudents({}, token).catch(() => []), fetchPackages(undefined, token).catch(() => []),
      ]);
      setClasses(cls); setSchedules(scheds); setStudents(stuList); setPackages(pkgs);
      if (appData?.updateDashboardCache) {
        appData.updateDashboardCache((prev) => (prev ? { ...prev, classes: cls, schedules: scheds, students: stuList, packages: pkgs } : prev));
      }
    } catch (err: unknown) {
      setError((err as Error).message || 'Failed to load calendar data');
    } finally {
      setLoading(false);
    }
  }, [token, classes.length, appData]);

  useEffect(() => {
    if (shouldFetchCalendarData(appData)) void loadCalendarData(false);
  }, [token, appData?.dashboardData, appData?.dashboardFresh, appData?.dashboardLoading]);

  return { classes, schedules, students, packages, loading, error, loadCalendarData };
}
