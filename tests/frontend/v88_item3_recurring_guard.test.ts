import { describe, it, expect, vi, afterEach } from 'vitest';
import { generateCalendarEvents, getWeekDates } from '../../src/domains/dashboard/calendarEventGenerator';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { shouldSkipVirtualEvent } from '../../src/domains/calendar/recurringEventGuard';
import { Student } from '../../src/domains/students/studentTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { WeeklyScheduleEntry } from '../../src/domains/classes/scheduleApi';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('v88 Item 3: Guard virtual recurring calendar events on past dates & non-active statuses', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // 2026-12-05 is Saturday; week Mon 2026-11-30 .. Sun 2026-12-06
  const weekDates = getWeekDates('2026-11-30');
  const activeTz = 'Asia/Kolkata';

  const makeSchedule = (studentId: string, day = 'WEDNESDAY'): WeeklyScheduleEntry => ({
    schedule_id: `sch_${studentId}`,
    student_id: studentId,
    day_of_week: day,
    start_time: '14:30',
    end_time: '15:30',
    is_active: true,
  });

  it('unit-tests shouldSkipVirtualEvent for past dates, blocked student statuses, and blocked package statuses', () => {
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-02', todayStr: '2026-12-05', studentStatus: 'ACTIVE', packageStatus: 'ACTIVE' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-05', todayStr: '2026-12-05', studentStatus: 'ACTIVE', packageStatus: 'ACTIVE' })).toBe(false);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'HOLD', packageStatus: 'ACTIVE' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'paused', packageStatus: 'ACTIVE' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'INACTIVE', packageStatus: 'ACTIVE' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'ARCHIVED', packageStatus: 'ACTIVE' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'ACTIVE', packageStatus: 'HOLD' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'ACTIVE', packageStatus: 'PAUSED' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'ACTIVE', packageStatus: 'CANCELLED' })).toBe(true);
    expect(shouldSkipVirtualEvent({ dateStr: '2026-12-06', todayStr: '2026-12-05', studentStatus: 'ACTIVE', packageStatus: 'VOID' })).toBe(true);
  });

  it('produces zero events for a student with status HOLD and active schedule (no sessions)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T10:00:00+05:30'));

    const sidhant: Student = { student_id: 'STU_009', student_name: 'Sidhant', status: 'HOLD' };
    const pkg: Package = { student_id: 'STU_009', start_date: '2026-11-01', end_date: '2027-01-31', status: 'ACTIVE', classes_purchased: 20 };
    const sched = makeSchedule('STU_009', 'SUNDAY'); // 2026-12-06 is future in the week

    const events = generateCalendarEvents({
      datedSessions: [],
      recurringSchedules: [sched, makeSchedule('STU_009', 'WEDNESDAY')],
      students: [sidhant],
      packages: [pkg],
      weekDates,
      activeTz,
    });
    expect(events).toHaveLength(0);

    const cols = buildDayColumns({
      datedSessions: [],
      recurringSchedules: [sched],
      students: [sidhant],
      packages: [pkg],
      weekDates,
      activeTz,
    });
    expect(cols.flatMap((c) => c.events)).toHaveLength(0);
  });

  it('produces zero events when package status is HOLD even if student is ACTIVE', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T10:00:00+05:30'));

    const stu: Student = { student_id: 'STU_PKG_HOLD', student_name: 'Active Stu', status: 'ACTIVE' };
    const pkg: Package = { student_id: 'STU_PKG_HOLD', start_date: '2026-11-01', end_date: '2027-01-31', status: 'HOLD', classes_purchased: 20 };

    const events = generateCalendarEvents({
      datedSessions: [],
      recurringSchedules: [makeSchedule('STU_PKG_HOLD', 'SUNDAY')],
      students: [stu],
      packages: [pkg],
      weekDates,
      activeTz,
    });
    expect(events).toHaveLength(0);
  });

  it('draws virtual events only for today and later when student and package are ACTIVE, never for past dates', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T10:00:00+05:30'));

    const stu: Student = { student_id: 'STU_ACT', student_name: 'Active Kid', status: 'ACTIVE' };
    const pkg: Package = { student_id: 'STU_ACT', start_date: '2026-11-01', end_date: '2027-01-31', status: 'ACTIVE', classes_purchased: 20 };
    const scheds = [
      makeSchedule('STU_ACT', 'WEDNESDAY'), // 2026-12-02 (past) -> skipped
      makeSchedule('STU_ACT', 'SATURDAY'),  // 2026-12-05 (today) -> drawn
      makeSchedule('STU_ACT', 'SUNDAY'),    // 2026-12-06 (future) -> drawn
    ];

    const events = generateCalendarEvents({
      datedSessions: [],
      recurringSchedules: scheds,
      students: [stu],
      packages: [pkg],
      weekDates,
      activeTz,
    });
    expect(events.map((e) => e.schedule_date)).toEqual(['2026-12-05', '2026-12-06']);
  });

  it('always draws real dated sessions on past dates and for HOLD students', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T10:00:00+05:30'));

    const holdStu: Student = { student_id: 'STU_009', student_name: 'Sidhant', status: 'HOLD' };
    const pastRealSession: ClassSession = {
      session_id: 'cls_real_past',
      student_id: 'STU_009',
      student_name: 'Sidhant',
      schedule_date: '2026-12-02',
      schedule_time: '14:30',
      start_time: '14:30',
      duration_minutes: 60,
      status: 'COMPLETED',
      session_status: 'COMPLETED',
      attendance_status: 'PRESENT',
    };

    const events = generateCalendarEvents({
      datedSessions: [pastRealSession],
      recurringSchedules: [makeSchedule('STU_009', 'WEDNESDAY'), makeSchedule('STU_009', 'SUNDAY')],
      students: [holdStu],
      packages: [{ student_id: 'STU_009', start_date: '2026-11-01', end_date: '2027-01-31', status: 'ACTIVE', classes_purchased: 20 }],
      weekDates,
      activeTz,
    });
    expect(events).toHaveLength(1);
    expect(events[0].session_id).toBe('cls_real_past');
    expect(events[0].schedule_date).toBe('2026-12-02');
  });
});
