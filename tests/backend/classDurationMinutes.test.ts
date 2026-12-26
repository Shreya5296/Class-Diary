import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const ClassValidation = require('../../02-backend/apps-script/classes/ClassValidation.gs');
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
const PackageRepository = require('../../02-backend/apps-script/packages/PackageRepository.gs');
const RenewalSessionTransition = require('../../02-backend/apps-script/packages/RenewalSessionTransition.gs');

describe('Item 4: ClassSessions duration_minutes per row (30, 40, 60 only)', () => {
  it('validates allowed durations 30, 40, and 60 only', () => {
    expect(ClassValidation.isValidClassDurationMinutes(30)).toBe(true);
    expect(ClassValidation.isValidClassDurationMinutes(40)).toBe(true);
    expect(ClassValidation.isValidClassDurationMinutes(60)).toBe(true);
    expect(ClassValidation.isValidClassDurationMinutes(45)).toBe(false);
    expect(ClassValidation.isValidClassDurationMinutes(90)).toBe(false);

    const bad = ClassValidation.validateClassScheduleInput({
      student_id: 'S1',
      schedule_date: '2026-12-28',
      schedule_time: '16:00',
      scheduled_start: '2026-12-28T16:00:00+05:30',
      scheduled_end: '2026-12-28T16:45:00+05:30',
      duration_minutes: 45,
    });
    expect(bad.valid).toBe(false);
    expect(bad.errors.duration_minutes).toBeDefined();
  });

  it('backfills blank duration_minutes from preferred package map and readers ignore package duration afterward', () => {
    const ss = new MockSpreadsheet();
    const stu = ss.insertSheet('Students');
    stu.appendRow(SheetRegistry.getExpectedHeaders('Students'));
    stu.appendRow(['S1', 'Aarav', 'P', '999', '', '', '', 'Piano', 'ACTIVE', '']);
    stu.appendRow(['S2', 'Diya', 'P', '998', '', '', '', 'Math', 'ACTIVE', '']);

    const pkg = ss.insertSheet('Packages');
    pkg.appendRow(SheetRegistry.getExpectedHeaders('Packages'));
    pkg.appendRow(['S1', 'Aarav', 'Per Class', 'INR', 1000, 100, 10, '2026-12-01', '', '', 30, 'Mon - 4:00 PM']);
    pkg.appendRow(['S2', 'Diya', 'Per Class', 'INR', 2000, 200, 10, '2026-12-01', '', '', 40, 'Tue - 5:00 PM']);

    const cs = ss.insertSheet('ClassSessions');
    cs.appendRow(['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes']);
    cs.appendRow(['S1', 'Aarav', '2026-12-07', '16:00', 'PRESENT', 'COMPLETED', true, '', '']);
    cs.appendRow(['S2', 'Diya', '2026-12-08', '17:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    const res = ClassRepository.Classes_backfillDurationMinutes(ss);
    expect(res.success).toBe(true);
    expect(res.data.backfilledCount).toBe(2);
    expect(res.data.distribution).toEqual({ '30': 1, '40': 1 });

    // Now change S1's package duration to 60; row MUST still return 30
    pkg.rows[1][10] = 60;
    const loaded = ClassRepository.Classes_getAll(ss);
    expect(loaded.find((c: any) => c.student_id === 'S1').duration_minutes).toBe(30);
    expect(loaded.find((c: any) => c.student_id === 'S2').duration_minutes).toBe(40);
  });

  it('writes duration_minutes on renewal generated sessions and rejects invalid duration on update', () => {
    const ss = new MockSpreadsheet();
    const stu = ss.insertSheet('Students');
    stu.appendRow(SheetRegistry.getExpectedHeaders('Students'));
    stu.appendRow(['S1', 'Aarav', 'P', '999', '', '', '', 'Piano', 'ACTIVE', '']);
    const pkg = ss.insertSheet('Packages');
    pkg.appendRow(SheetRegistry.getExpectedHeaders('Packages'));
    pkg.appendRow(['S1', 'Aarav', 'Fixed', 'INR', 1000, 250, 4, '2026-12-01', '2027-01-31', '', 40, 'Mon - 4:00 PM']);
    const cs = ss.insertSheet('ClassSessions');
    cs.appendRow(SheetRegistry.getExpectedHeaders('ClassSessions'));

    ClassService._setPackageRepository(PackageRepository);
    RenewalSessionTransition._setClassRepo(ClassRepository);
    const created = RenewalSessionTransition._generateNewRenewalSessions(
      ss, 'S1', 'Aarav',
      [{ day_of_week: 'MONDAY', start_time: '16:00' }],
      '2026-12-07', 2, 40, '2027-01-31', [], null, 'pkg_r1'
    );
    expect(created).toBe(2);
    const rows = ClassRepository.Classes_getAll(ss);
    expect(rows.length).toBe(2);
    expect(rows[0].duration_minutes).toBe(40);
    expect(rows[1].duration_minutes).toBe(40);

    const badUpd = ClassService.Classes_update(ss, { session_id: rows[0].session_id, duration_minutes: 45 });
    expect(badUpd.success).toBe(false);
    expect(badUpd.code).toBe('VALIDATION_ERROR');
  });
});
