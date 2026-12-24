import { useState, useEffect, useRef } from 'react';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { WeeklyScheduleEntry, fetchSchedules } from './scheduleApi';
import { fetchStudents } from '../students/studentApi';
import { fetchPackages } from '../packages/packageApi';
import { calculateEndTime } from './scheduleDurationCalculator';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSavedTimezone } from '../../lib/userPreferences';
import { useOptionalAppData } from '../../context/AppDataContext';
import {
  getInitialClassStartTime,
  getMatchingScheduleTime,
  isTimeInFutureForDate,
} from './classStartTimeResolver';

interface InitialScheduleValues {
  date?: string;
  time?: string;
  durationMinutes?: number;
  preserveInitialSlot?: boolean;
}

const INELIGIBLE_PKG_STATUSES = new Set(['VOID', 'CANCELLED', 'CLOSED', 'EXPIRED', 'EXHAUSTED']);

export function isClassDateInPast(dateStr: string, now: Date = new Date(), timeZone: string = getSavedTimezone() || 'Asia/Kolkata'): boolean {
  return Boolean(dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr < toInputDateFormat(now, timeZone));
}

/** Picks the package a new class will draw credit from (chronological order, skipping ineligible/exhausted). */
export function resolveCreditPackageForClass(packages: Package[], studentId?: string): Package | undefined {
  const pool = (studentId ? packages.filter((p) => p.student_id === studentId) : packages)
    .filter((p) => !INELIGIBLE_PKG_STATUSES.has(String(p.status || p.package_status || 'ACTIVE').trim().toUpperCase()))
    .sort((a, b) => String(a.start_date || a.package_id || '').localeCompare(String(b.start_date || b.package_id || '')));
  if (pool.length === 0) return (studentId ? packages.filter((p) => p.student_id === studentId) : packages).find((p) => p.status === 'ACTIVE') || packages[0];
  const withRemaining = pool.find((p) => {
    if (p.remaining_classes !== undefined && p.remaining_classes !== null) return Number(p.remaining_classes) > 0;
    const purchased = Number(p.classes_purchased !== undefined ? p.classes_purchased : p.total_classes) || 0;
    const consumed = Number(p.consumed_classes !== undefined ? p.consumed_classes : p.classes_consumed) || 0;
    return purchased > 0 ? purchased - consumed > 0 : true;
  });
  return withRemaining || pool[0];
}

export function resolvePackageDuration(pkg?: Package | null): number | null {
  const raw = pkg?.class_duration !== undefined && pkg?.class_duration !== null && (pkg.class_duration as unknown) !== ''
    ? Number(pkg.class_duration) : Number(pkg?.duration_minutes);
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}

function computeEndTime(startTime: string, durationMinutes: number): string | null {
  const std = calculateEndTime(startTime, durationMinutes);
  if (std !== null || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || durationMinutes <= 0) return std;
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + durationMinutes;
  if (total >= 24 * 60) return null;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function useClassScheduling(
  initialStudentId: string | undefined,
  token: string | null,
  nowOverride?: Date,
  initialValues?: InitialScheduleValues
) {
  const ctx = useOptionalAppData();
  const activeTz = getSavedTimezone() || 'Asia/Kolkata';
  const [selectedStudentId, setSelectedStudentIdState] = useState(
    initialStudentId && initialStudentId !== 'stu_general' ? initialStudentId : ''
  );
  const [students, setStudents] = useState<Student[]>([]);
  const [schedules, setSchedules] = useState<WeeklyScheduleEntry[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [classDate, setClassDate] = useState(() => initialValues?.date || toInputDateFormat(nowOverride || new Date(), activeTz));
  const [startTime, setStartTime] = useState(() =>
    initialValues?.time || getInitialClassStartTime(toInputDateFormat(nowOverride || new Date(), activeTz), nowOverride || new Date(), activeTz)
  );
  const [durationOverride, setDurationOverride] = useState<number | null>(() =>
    initialValues?.durationMinutes && Number(initialValues.durationMinutes) > 0 ? Number(initialValues.durationMinutes) : null
  );
  const [timeSource, setTimeSource] = useState<'recurring' | 'custom'>('custom');
  const [loading, setLoading] = useState(false);
  const preserveSlotRef = useRef(Boolean(initialValues?.preserveInitialSlot));

  const setSelectedStudentId = (nextId: string) => {
    if (nextId !== selectedStudentId) {
      setDurationOverride(null);
      setSchedules([]);
      setPackages([]);
    }
    setSelectedStudentIdState(nextId);
  };

  useEffect(() => {
    const next = initialStudentId && initialStudentId !== 'stu_general' ? initialStudentId : '';
    setSelectedStudentIdState(next);
  }, [initialStudentId]);

  useEffect(() => {
    if (ctx?.dashboardData) { setStudents(ctx.dashboardData.students || []); return; }
    fetchStudents({}, token).then(setStudents).catch(() => {});
  }, [ctx?.dashboardData, token]);

  useEffect(() => {
    if (!selectedStudentId) { setSchedules([]); setPackages([]); return; }
    if (ctx?.dashboardData) {
      setSchedules((ctx.dashboardData.schedules || []).filter((s) => s.student_id === selectedStudentId));
      setPackages((ctx.dashboardData.packages || []).filter((p) => p.student_id === selectedStudentId));
      setLoading(false); return;
    }
    let active = true;
    setLoading(true);
    Promise.all([fetchSchedules(selectedStudentId, token).catch(() => []), fetchPackages(selectedStudentId, token).catch(() => [])])
      .then(([schedList, pkgList]) => { if (!active) return; setSchedules(schedList); setPackages(pkgList); setLoading(false); });
    return () => { active = false; };
  }, [selectedStudentId, ctx?.dashboardData, token]);

  const cachedPkgs: Package[] = selectedStudentId
    ? ((ctx?.dashboardData?.packages || []) as Package[]).filter((p) => p.student_id === selectedStudentId) : [];
  const activePkg = resolveCreditPackageForClass(packages.length > 0 ? packages : cachedPkgs, selectedStudentId);
  const packageDuration = resolvePackageDuration(activePkg);
  const durationMinutes = durationOverride ?? packageDuration ?? 60;
  const hasPackageDuration = durationOverride === null && packageDuration !== null;

  useEffect(() => {
    if (preserveSlotRef.current || !classDate || !/^\d{4}-\d{2}-\d{2}$/.test(classDate)) return;
    const now = nowOverride || new Date();
    const candidate = getMatchingScheduleTime(classDate, schedules);
    if (candidate) {
      setStartTime(isTimeInFutureForDate(classDate, candidate, now, activeTz) ? candidate : '');
      setTimeSource('recurring');
    } else {
      setStartTime((prev) => (prev && !isTimeInFutureForDate(classDate, prev, now, activeTz) ? '' : prev));
      setTimeSource('custom');
    }
  }, [classDate, schedules, activeTz, nowOverride]);

  const handleDateChange = (nextDate: string) => { preserveSlotRef.current = false; setClassDate(nextDate); };
  const endTime = computeEndTime(startTime, durationMinutes);
  const selectedStudent = students.find((s) => s.student_id === selectedStudentId);

  return {
    selectedStudentId, setSelectedStudentId, students, selectedStudent,
    classDate, setClassDate: handleDateChange, startTime, setStartTime,
    timeSource, durationMinutes, setDurationMinutes: (mins: number) => setDurationOverride(mins > 0 ? mins : null),
    packageDuration, isDurationOverridden: durationOverride !== null, hasPackageDuration, endTime, loading,
  };
}
