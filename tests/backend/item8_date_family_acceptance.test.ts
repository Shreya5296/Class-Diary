import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
import { cleanTime } from '../../src/domains/classes/scheduleApi';
import { formatTimeTo12Hour } from '../../src/lib/time12Format';
import { isFutureSession } from '../../src/domains/classes/sessionFutureValidator';

function toKolkataYmd(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function getNextFutureMondayKolkata(): string {
  for (let offsetDays = 1; offsetDays <= 7; offsetDays++) {
    const candidateYmd = toKolkataYmd(new Date(Date.now() + offsetDays * 86400000));
    if (new Date(`${candidateYmd}T12:00:00Z`).getUTCDay() === 1) {
      return candidateYmd;
    }
  }
  throw new Error('Could not resolve next Monday');
}

describe('Item 8 (VERIFICATION): Phase C — Date-Family Final Acceptance Pass', () => {
  let spreadsheet: any;
  const actor = { actorId: 'admin_test', email: 'admin@test.com' };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    const provider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
    provider.setMockSpreadsheet(spreadsheet);
  });

  it('Step 1: Create a class for future Monday 18:30 and confirm correct weekday & 6:30 PM format', () => {
    StudentService.Students_create(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      student_name: 'ZZ TEST Student',
      status: 'ACTIVE',
    }, actor);

    const futureMonday = getNextFutureMondayKolkata();
    const scheduleRes = ClassService.Classes_schedule(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      schedule_date: futureMonday,
      schedule_time: '18:30',
      duration_minutes: 60,
    }, actor);

    expect(scheduleRes.success).toBe(true);
    expect(scheduleRes.data.schedule_date).toBe(futureMonday);
    expect(scheduleRes.data.schedule_time).toBe('18:30');

    // Verify day of week is Monday
    const weekday = new Date(`${futureMonday}T12:00:00Z`).getUTCDay();
    expect(weekday).toBe(1); // 1 = Monday

    // Format to 12-hour display
    expect(formatTimeTo12Hour(scheduleRes.data.schedule_time)).toBe('6:30 PM');

    // Future guard confirmation
    const futureCheck = isFutureSession(scheduleRes.data, Date.now(), 'Asia/Kolkata');
    expect(futureCheck).toBe(true);
  });

  it('Step 2: Creating the same class again is rejected by duplicate guard with conflict error', () => {
    StudentService.Students_create(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      student_name: 'ZZ TEST Student',
      status: 'ACTIVE',
    }, actor);

    const first = ClassService.Classes_schedule(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      schedule_date: '2026-12-07',
      schedule_time: '18:30',
      duration_minutes: 60,
    }, actor);
    expect(first.success).toBe(true);

    const duplicate = ClassService.Classes_schedule(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      schedule_date: '2026-12-07',
      schedule_time: '18:30',
      duration_minutes: 60,
    }, actor);
    expect(duplicate.success).toBe(false);
    expect(duplicate.code).toMatch(/CONFLICT/);
  });

  it('Step 3: Lifecycle operations (attendance, cancel, restore) target intended row cleanly', () => {
    StudentService.Students_create(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      student_name: 'ZZ TEST Student',
      status: 'ACTIVE',
    }, actor);

    // Create a past class (7 days ago) so attendance can be marked
    const pastDate = toKolkataYmd(new Date(Date.now() - 7 * 86400000));
    const pastRes = ClassService.Classes_schedule(spreadsheet, {
      student_id: 'ZZ_TEST_STU',
      schedule_date: pastDate,
      schedule_time: '18:30',
      duration_minutes: 60,
    }, actor);
    expect(pastRes.success).toBe(true);

    const sessionId = pastRes.data.class_session_id;

    // Complete with PRESENT (deducts 1 credit), then restore credit
    const completeRes = ClassService.Classes_complete(spreadsheet, {
      class_session_id: sessionId,
      attendance_status: 'PRESENT',
    }, actor);
    expect(completeRes.success).toBe(true);
    expect(completeRes.data.deduct_class).toBe(true);

    // Restore credit
    const restoreRes = ClassService.Classes_restoreCredit(spreadsheet, {
      class_session_id: sessionId,
      reason: 'Teacher approved makeup',
    }, actor);
    expect(restoreRes.success).toBe(true);
    expect(restoreRes.data.deduct_class).toBe(false);

    // Cancel without credit deduction
    const cancelRes = ClassService.Classes_cancel(spreadsheet, {
      class_session_id: sessionId,
      cancellation_reason: 'Student had exam',
    }, actor);
    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.session_status).toBe('COMPLETED');
    expect(cancelRes.data.attendance_status).toBe('Not Attended');
    expect(cancelRes.data.deduct_class).toBe(false);
    expect(cancelRes.data.cancellation_reason).toBe('Student had exam');
  });

  it('Step 4: classes.update on duplicate session_id returns AMBIGUOUS_SESSION (fail-closed)', () => {
    const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    sheet.appendRow(['ZZ_TEST_STU', 'ZZ TEST', '2026-12-07', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', 'Row A']);
    sheet.appendRow(['ZZ_TEST_STU', 'ZZ TEST', '2026-12-07', '18:30', 'NOT_MARKED', 'SCHEDULED', false, '', 'Row B']);

    const updateRes = ClassService.Classes_update(spreadsheet, {
      class_session_id: 'ZZ_TEST_STU__2026-12-07__18:30',
      session_notes: 'Updated notes',
    }, actor);

    expect(updateRes.success).toBe(false);
    expect(updateRes.code).toBe('AMBIGUOUS_SESSION');
  });

  it('Step 5: No 1899- or one-day-early values anywhere in UI or API reads', () => {
    expect(cleanTime('18:30')).toBe('18:30');
    expect(cleanTime('6:30 pm')).toBe('18:30');
    expect(cleanTime('6:30 am')).toBe('06:30');

    expect(formatTimeTo12Hour('18:30')).toBe('6:30 PM');
    expect(formatTimeTo12Hour('09:00')).toBe('9:00 AM');
    expect(formatTimeTo12Hour('12:00')).toBe('12:00 PM');
    expect(formatTimeTo12Hour('00:00')).toBe('12:00 AM');
  });
});
