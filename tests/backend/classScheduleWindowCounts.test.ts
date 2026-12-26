import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/mockSpreadsheet';
import { mergeSliceByScope } from '../../src/context/appDataMerge';

const require = createRequire(import.meta.url);
const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');
const ClassHandlers = require('../../02-backend/apps-script/classes/ClassHandlers.gs');

describe('Windowed page.classes server total counts', () => {
  it('windows only past rows and returns every upcoming class regardless of how far in the future it is', () => {
    const ss: any = new MockSpreadsheet();
    const stu = ss.insertSheet('Students');
    stu.appendRow(['student_id', 'student_name', 'status']);
    stu.appendRow(['S1', 'Seerat', 'ACTIVE']);
    const pkg = ss.insertSheet('Packages');
    pkg.appendRow(['student_id', 'student_name', 'plan_type', 'currency', 'package_price', 'per_class', 'classes_purchased', 'start_date', 'end_date', 'next_due_date', 'class_duration', 'class_schedule']);
    pkg.appendRow(['S1', 'Seerat', 'Per Class', 'INR', 10000, 1000, 10, '2026-01-01', '2027-06-01', '', 60, '']);
    const cls = ss.insertSheet('ClassSessions');
    cls.appendRow(['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes', 'duration_minutes']);
    // 2 old past rows (outside window), 1 in-window past row, 1 in-window upcoming row, 1 far-future upcoming row
    cls.appendRow(['S1', 'Seerat', '2026-01-19', '18:00', 'PRESENT', 'COMPLETED', true, '', 'oldest', 60]);
    cls.appendRow(['S1', 'Seerat', '2026-02-01', '18:00', 'PRESENT', 'COMPLETED', true, '', 'old', 60]);
    cls.appendRow(['S1', 'Seerat', '2026-12-20', '10:00', 'PRESENT', 'COMPLETED', true, '', 'recent', 60]);
    cls.appendRow(['S1', 'Seerat', '2027-01-05', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', 'near-future', 60]);
    cls.appendRow(['S1', 'Seerat', '2027-05-26', '14:30', 'NOT_MARKED', 'SCHEDULED', false, '', 'far-future', 60]);

    const windowed = ReportService.Reports_getPageClasses(ss, { from: '2026-11-01', to: '2027-02-01' }).data;
    expect(windowed.classes.length).toBe(3); // recent past + near-future + far-future
    expect(windowed.classes.some((c: any) => c.schedule_date === '2027-05-26')).toBe(true);
    expect(windowed.classes.some((c: any) => c.schedule_date === '2026-01-19')).toBe(false);
    expect(windowed.total_classes_count).toBe(5);
    expect(windowed.total_upcoming_count).toBe(2);
    expect(windowed.total_past_count).toBe(3);
    expect(windowed.range_from).toBe('2026-11-01');
    expect(windowed.range_to).toBeNull();

    const full = ReportService.Reports_getPageClasses(ss, { all: true }).data;
    expect(full.classes.length).toBe(5);
    expect(full.range_from).toBeNull();
    expect(full.range_to).toBeNull();
    expect(full.classes[0].schedule_date).toBe('2026-01-19');
  });

  it('classes.list scope=past and scope=upcoming match time-only split including past SCHEDULED rows', () => {
    const ss: any = new MockSpreadsheet();
    const cls = ss.insertSheet('ClassSessions');
    cls.appendRow(['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes', 'duration_minutes']);
    cls.appendRow(['S1', 'Seerat', '2026-12-01', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', 'past-unmarked', 60]);
    cls.appendRow(['S1', 'Seerat', '2027-05-01', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', 'future-scheduled', 60]);
    cls.appendRow(['S1', 'Seerat', '2027-05-02', '10:00', 'CANCELLED', 'CANCELLED', false, 'Cancelled', '', 60]);

    const ops: Record<string, any> = {};
    ClassHandlers.registerClassOperations({ registerOperation: (n: string, fn: any) => { ops[n] = fn; } });

    const past = ops['classes.list']({ spreadsheet: ss, payload: { scope: 'past' } }).data;
    const upcoming = ops['classes.list']({ spreadsheet: ss, payload: { scope: 'upcoming' } }).data;
    expect(past.map((c: any) => c.schedule_date).sort()).toEqual(['2026-12-01', '2027-05-02']);
    expect(upcoming.map((c: any) => c.schedule_date)).toEqual(['2027-05-01']);
  });

  it('does not let a windowed page.classes slice truncate an already-loaded full class history', () => {
    const prev: any = {
      students: [],
      packages: [],
      schedules: [],
      classes: [
        { session_id: 'old', student_id: 'S1', schedule_date: '2026-01-19', schedule_time: '18:00' },
        { session_id: 'recent', student_id: 'S1', schedule_date: '2026-12-20', schedule_time: '10:00' }
      ],
      total_classes_count: 2,
      total_upcoming_count: 0,
      total_past_count: 2
    };
    const windowedSlice: any = {
      classes: [
        { session_id: 'recent', student_id: 'S1', schedule_date: '2026-12-20', schedule_time: '10:00' }
      ],
      range_from: '2026-11-01',
      range_to: '2027-02-01',
      total_classes_count: 2,
      total_upcoming_count: 0,
      total_past_count: 2
    };
    const { merged, hasFullClasses } = mergeSliceByScope(prev, windowedSlice, 'classes', true);
    expect(hasFullClasses).toBe(true);
    expect(merged.classes.length).toBe(2);
    expect(merged.classes.some((c: any) => c.session_id === 'old')).toBe(true);
  });
});
