import { useState, useEffect, useRef } from 'react';
import { Student } from '../students/studentTypes';
import { Package } from '../packages/packageTypes';
import { WeeklyScheduleEntry, fetchSchedules } from './scheduleApi';
import { fetchStudents } from '../students/studentApi';
import { fetchPackages } from '../packages/packageApi';
import { calculateEndTime } from './scheduleDurationCalculator';
import { toInputDateFormat } from '../../lib/dateFormat';
import { getSavedTimezone } from '../../lib/userPreferences';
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

export function useClassScheduling(
  initialStudentId: string | undefined,
  token: string | null,
  nowOverride?: Date,
  initialValues?: InitialScheduleValues
) {
  const activeTz = getSavedTimezone() || 'Asia/Kolkata';
  const [selectedStudentId, setSelectedStudentId] = useState(
    initialStudentId && initialStudentId !== 'stu_general' ? initialStudentId : ''
  );
  const [students, setStudents] = useState<Student[]>([]);
  const [schedules, setSchedules] = useState<WeeklyScheduleEntry[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [classDate, setClassDate] = useState(
    () => initialValues?.date || toInputDateFormat(nowOverride || new Date(), activeTz)
  );
  const [startTime, setStartTime] = useState(() =>
    initialValues?.time || getInitialClassStartTime(toInputDateFormat(nowOverride || new Date(), activeTz), nowOverride || new Date(), activeTz)
  );
  const [timeSource, setTimeSource] = useState<'recurring' | 'custom'>('custom');
  const [loading, setLoading] = useState(false);
  const preserveSlotRef = useRef(Boolean(initialValues?.preserveInitialSlot));

  useEffect(() => {
    setSelectedStudentId(initialStudentId && initialStudentId !== 'stu_general' ? initialStudentId : '');
  }, [initialStudentId]);

  useEffect(() => {
    fetchStudents({}, token).then(setStudents).catch(() => {});
  }, [token]);

  useEffect(() => {
    if (!selectedStudentId) {
      setSchedules([]);
      setPackages([]);
      return;
    }
    setLoading(true);
    Promise.all([
      fetchSchedules(selectedStudentId, token).catch(() => []),
      fetchPackages(selectedStudentId, token).catch(() => []),
    ]).then(([schedList, pkgList]) => {
      setSchedules(schedList);
      setPackages(pkgList);
      setLoading(false);
    });
  }, [selectedStudentId, token]);

  const activePkg = packages.find((p) => p.status === 'ACTIVE') || packages[0];
  const durationMinutes = Number(initialValues?.durationMinutes) || Number(activePkg?.class_duration) || 60;

  // Derive start time whenever classDate or schedules change; clear to blank if today's time is already past
  useEffect(() => {
    if (preserveSlotRef.current) return;
    if (!classDate || !/^\d{4}-\d{2}-\d{2}$/.test(classDate)) return;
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

  const handleDateChange = (nextDate: string) => {
    preserveSlotRef.current = false;
    setClassDate(nextDate);
  };

  const endTime = calculateEndTime(startTime, durationMinutes);
  const selectedStudent = students.find((s) => s.student_id === selectedStudentId);

  return {
    selectedStudentId, setSelectedStudentId, students, selectedStudent,
    classDate, setClassDate: handleDateChange, startTime, setStartTime,
    timeSource, durationMinutes, hasPackageDuration: Boolean(activePkg?.class_duration), endTime, loading,
  };
}
