import { describe, it, expect, beforeEach } from 'vitest';
import { mergeSliceByScope, loadMergedPersistedSnapshot } from '../../src/context/appDataMerge';
import { savePersistedAppData, loadPersistedAppData } from '../../src/context/appDataPersist';
import { splitAndSortSessions } from '../../src/domains/classes/classSorting';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { generateCalendarEvents, getWeekDates } from '../../src/domains/dashboard/calendarEventGenerator';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { getMonthGridDates } from '../../src/domains/calendar/calendarDateUtils';
import { classifyStudentClassesForDelete } from '../../src/domains/students/deleteStudentMessage';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { Student } from '../../src/domains/students/studentTypes';

function makeStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => store.clear(),
    get length() { return store.size; },
    key: (i: number) => Array.from(store.keys())[i] ?? null,
  };
}

const mk = (d: string, id = `STU_T__${d}__17:00`): ClassSession => ({
  session_id: id, class_session_id: id, student_id: 'STU_T', student_name: 'Test Stu',
  schedule_date: d, schedule_time: '17:00', start_time: '17:00',
  scheduled_start: `${d}T17:00:00+05:30`, scheduled_end: `${d}T18:00:00+05:30`,
  duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED',
  deduct_class: false, package_id: 'pkgrow_2',
});

describe('Item 3: deleted extra-class row never resurrects on refresh/reload and counts match list', () => {
  beforeEach(() => {
    (globalThis as any).localStorage = makeStorage();
    (globalThis as any).sessionStorage = makeStorage();
  });

  it('calendar slice replaces classes inside its authoritative range, dropping deleted 23 Jan immediately', () => {
    const oldClasses = [mk('2027-01-02'), mk('2027-01-09'), mk('2027-01-16'), mk('2027-01-23')];
    const pkg: Package = { package_id: 'pkgrow_2', student_id: 'STU_T', classes_purchased: 4, start_date: '2027-01-02', end_date: '2027-01-16', status: 'ACTIVE' };
    const stu: Student = { student_id: 'STU_T', student_name: 'Test Stu', status: 'ACTIVE', subject: 'Math' } as Student;
    const prev: any = { students: [stu], packages: [{ ...pkg, end_date: '2027-01-23' }], schedules: [], classes: oldClasses };

    // Fresh server slice after deleting 23 Jan and inserting 10 Jan
    const freshClasses = [mk('2027-01-02'), mk('2027-01-09'), mk('2027-01-10'), mk('2027-01-16')];
    const { merged } = mergeSliceByScope(prev, {
      students: [stu], packages: [pkg], classes: freshClasses,
      externalCalendar: { events: [], stale: false, last_synced_at: null, sync_error: null, range_from: '2026-12-28', range_to: '2027-01-31' },
    }, 'calendar', true);

    expect(merged.classes.map((c) => c.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);

    const nowMs = new Date('2026-12-27T10:00:00+05:30').getTime();
    const split = splitAndSortSessions(merged.classes, nowMs, 'Asia/Kolkata');
    expect(split.upcoming).toHaveLength(4);
    expect(split.past).toHaveLength(0);
    const summary = getCreditBookingSummary(merged.classes, 'STU_T', 4, nowMs);
    expect(summary.bookedCount).toBe(split.upcoming.length);
    expect(summary.headline).toBe('4 credits left, 4 classes booked');

    const recurring = [{ schedule_id: 'r1', student_id: 'STU_T', day_of_week: 'SATURDAY', start_time: '17:00', end_time: '18:00', is_active: true }];
    const monthEvents = generateCalendarEvents({ datedSessions: merged.classes, recurringSchedules: recurring, students: [stu], packages: [pkg], weekDates: getMonthGridDates(2027, 1), activeTz: 'Asia/Kolkata' });
    expect(monthEvents.map((e) => e.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);
    const weekCols = buildDayColumns({ datedSessions: merged.classes, recurringSchedules: recurring, students: [stu], weekDates: getWeekDates('2027-01-18'), activeTz: 'Asia/Kolkata', packages: [pkg] });
    expect(weekCols.find((c) => c.dateKey === '2027-01-23')?.events).toHaveLength(0);
    expect(classifyStudentClassesForDelete(merged.classes).total).toBe(4);
  });

  it('fresh tab load does not resurrect deleted class from older persisted classes snapshot', () => {
    const userKey = 'tutor@example.com';
    savePersistedAppData(userKey, 'classes', { classes: [mk('2027-01-02'), mk('2027-01-09'), mk('2027-01-16'), mk('2027-01-23')] });
    // Simulate a newer app snapshot saved after deleting 23 Jan and adding 10 Jan
    const oldSaved = loadPersistedAppData(userKey, 'classes')!.savedAt;
    const storage = (globalThis as any).localStorage;
    storage.setItem(`cd_appdata_app_${userKey}`, JSON.stringify({
      savedAt: oldSaved + 5000,
      data: { students: [], packages: [], schedules: [], classes: [mk('2027-01-02'), mk('2027-01-09'), mk('2027-01-10'), mk('2027-01-16')] },
    }));

    const reloaded = loadMergedPersistedSnapshot(userKey, 'classes');
    expect(reloaded?.data.classes.map((c) => c.schedule_date).sort()).toEqual(['2027-01-02', '2027-01-09', '2027-01-10', '2027-01-16']);
  });
});
