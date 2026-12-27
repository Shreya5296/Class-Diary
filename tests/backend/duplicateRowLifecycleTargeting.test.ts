import { describe, it, expect, beforeEach } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';

const { registerStudentOperations } = require('../../02-backend/apps-script/students/StudentHandlers.gs');
const { registerPackageOperations } = require('../../02-backend/apps-script/packages/PackageHandlers.gs');
const { registerClassOperations } = require('../../02-backend/apps-script/classes/ClassHandlers.gs');
const { Classes_getAll } = require('../../02-backend/apps-script/classes/ClassRepository.gs');

describe('Fix 4: Prefer live (non-CANCELLED) row when session_id is shared across multiple rows', () => {
  let spreadsheet: any;
  const registry: Record<string, Function> = {};
  const mockRouter = {
    registerOperation: (name: string, fn: Function) => {
      registry[name] = fn;
    },
  };

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    registerStudentOperations(mockRouter);
    registerPackageOperations(mockRouter);
    registerClassOperations(mockRouter);
  });

  it('classes.cancel targets the live SCHEDULED row when a CANCELLED row shares the same session_id', () => {
    const studentRes = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Dup Student', phone: '9555544444', parent_name: 'Dup Parent' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_d_stu',
    });
    const studentId = studentRes.data.student_id;
    const sessionId = `${studentId}__2026-12-10__10:00`;

    // Directly seed legacy duplicate data in the ClassSessions sheet:
    // [student_id, student_name, schedule_date, schedule_time, attendance_status, session_status, deduct_class, cancellation_reason, session_notes]
    const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    sheet.appendRow([studentId, 'Dup Student', '2026-12-10', '10:00', 'CANCELLED', 'CANCELLED', false, 'Old cancel', '']);
    sheet.appendRow([studentId, 'Dup Student', '2026-12-10', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    const beforeSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(beforeSessions).toHaveLength(2);
    expect(beforeSessions[0].session_status).toBe('COMPLETED');
    expect(beforeSessions[0].attendance_status).toBe('Not Attended');
    expect(beforeSessions[1].session_status).toBe('SCHEDULED');

    // Call classes.cancel on the shared session_id
    const cancelRes = registry['classes.cancel']({
      spreadsheet,
      payload: {
        session_id: sessionId,
        cancellation_reason: 'Cancelled by tutor',
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_cancel_dup',
    });

    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.session_status).toBe('COMPLETED');
    expect(cancelRes.data.attendance_status).toBe('Not Attended');
    expect(cancelRes.data.cancellation_reason).toBe('Cancelled by tutor');

    // Both rows in datastore must now be COMPLETED / Not Attended (the live row was successfully transitioned)
    const afterSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(afterSessions).toHaveLength(2);
    expect(afterSessions[0].session_status).toBe('COMPLETED');
    expect(afterSessions[0].attendance_status).toBe('Not Attended');
    expect(afterSessions[0].cancellation_reason).toBe('Old cancel'); // original row untouched
    expect(afterSessions[1].session_status).toBe('COMPLETED');
    expect(afterSessions[1].attendance_status).toBe('Not Attended');
    expect(afterSessions[1].cancellation_reason).toBe('Cancelled by tutor'); // live row updated!

    // If cancel is called again when all rows are already cancelled, it returns the idempotent already-cancelled response
    const cancelAgainRes = registry['classes.cancel']({
      spreadsheet,
      payload: { session_id: sessionId, cancellation_reason: 'Repeat cancel check' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_cancel_dup_again',
    });
    expect(cancelAgainRes.success).toBe(true);
    expect(cancelAgainRes.data.session_status).toBe('COMPLETED');
    expect(cancelAgainRes.data.attendance_status).toBe('Not Attended');
  });

  it('classes.recordAttendance targets the live SCHEDULED row when a CANCELLED row shares the session_id', () => {
    const studentRes = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Att Student', phone: '9444433333', parent_name: 'Att Parent' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_att_stu',
    });
    const studentId = studentRes.data.student_id;
    const sessionId = `${studentId}__2026-11-20__10:00`;

    const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    sheet.appendRow([studentId, 'Att Student', '2026-11-20', '10:00', 'CANCELLED', 'CANCELLED', false, 'Cancelled earlier', '']);
    sheet.appendRow([studentId, 'Att Student', '2026-11-20', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    const attRes = registry['classes.recordAttendance']({
      spreadsheet,
      payload: {
        session_id: sessionId,
        outcome: 'PRESENT',
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_att_dup',
    });

    expect(attRes.success).toBe(true);
    expect(attRes.data.session_status).toBe('COMPLETED');
    expect(attRes.data.attendance_status).toBe('Attended');

    const afterSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(afterSessions[0].session_status).toBe('COMPLETED');
    expect(afterSessions[0].attendance_status).toBe('Not Attended');
    expect(afterSessions[1].session_status).toBe('COMPLETED'); // second row marked completed
    expect(afterSessions[1].attendance_status).toBe('Attended');
  });

  it('classes.restoreCredit targets the deducted row when another non-deducted row shares the session_id', () => {
    const studentRes = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Restore Student', phone: '9333322222', parent_name: 'Restore Parent' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_res_stu',
    });
    const studentId = studentRes.data.student_id;
    const sessionId = `${studentId}__2026-11-20__11:00`;

    const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    // Row 2: CANCELLED, deduct_class: false
    sheet.appendRow([studentId, 'Restore Student', '2026-11-20', '11:00', 'CANCELLED', 'CANCELLED', false, '', '']);
    // Row 3: CANCELLED_LATE, deduct_class: true
    sheet.appendRow([studentId, 'Restore Student', '2026-11-20', '11:00', 'CANCELLED_LATE', 'CANCELLED', true, 'Late', '']);

    const resCredit = registry['classes.restoreCredit']({
      spreadsheet,
      payload: { session_id: sessionId },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_res_credit',
    });

    expect(resCredit.success).toBe(true);
    expect(resCredit.data.deduct_class).toBe(false);

    const afterSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(afterSessions[0].deduct_class).toBe(false);
    expect(afterSessions[1].deduct_class).toBe(false); // second row was restored!
  });

  it('fails closed with AMBIGUOUS_SESSION when two live rows share one session_id and changes nothing', () => {
    const studentRes = registry['students.create']({
      spreadsheet,
      payload: { full_name: 'Ambiguous Student', phone: '9222211111', parent_name: 'Ambiguous Parent' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_amb_stu',
    });
    const studentId = studentRes.data.student_id;
    const sessionId = `${studentId}__2026-11-20__15:00`;

    // Create a package for the student
    const pkgRes = registry['packages.create']({
      spreadsheet,
      payload: {
        student_id: studentId,
        package_name: 'Standard Package',
        total_classes: 12,
        classes_purchased: 12,
        start_date: '2026-11-01',
        end_date: '2026-12-31',
      },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_amb_pkg',
    });
    expect(pkgRes.success).toBe(true);

    const sheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    // Seed two LIVE rows sharing the same session_id
    sheet.appendRow([studentId, 'Ambiguous Student', '2026-11-20', '15:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);
    sheet.appendRow([studentId, 'Ambiguous Student', '2026-11-20', '15:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    // Snapshot datastore rows and package balance before any calls
    const snapshotRows = JSON.parse(JSON.stringify(Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId)));
    const balanceBefore = registry['packages.getBalance']({ spreadsheet, payload: { student_id: studentId } });
    expect(snapshotRows).toHaveLength(2);

    // 1. Attempt attendance on ambiguous session -> must refuse with AMBIGUOUS_SESSION
    const attRes = registry['classes.recordAttendance']({
      spreadsheet,
      payload: { session_id: sessionId, outcome: 'PRESENT' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_amb_att',
    });
    expect(attRes.success).toBe(false);
    expect(attRes.code).toBe('AMBIGUOUS_SESSION');
    expect(attRes.message).toContain('duplicate live rows that must be resolved first');

    // Provably unchanged rows and balance
    const rowsAfterAtt = JSON.parse(JSON.stringify(Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId)));
    expect(rowsAfterAtt).toEqual(snapshotRows);
    const balanceAfterAtt = registry['packages.getBalance']({ spreadsheet, payload: { student_id: studentId } });
    expect(balanceAfterAtt).toEqual(balanceBefore);

    // 2. Attempt restoreCredit on ambiguous session -> must refuse with AMBIGUOUS_SESSION
    const restoreRes = registry['classes.restoreCredit']({
      spreadsheet,
      payload: { session_id: sessionId },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_amb_restore',
    });
    expect(restoreRes.success).toBe(false);
    expect(restoreRes.code).toBe('AMBIGUOUS_SESSION');
    expect(restoreRes.message).toContain('duplicate live rows that must be resolved first');

    // Provably unchanged rows and balance
    const rowsAfterRestore = JSON.parse(JSON.stringify(Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId)));
    expect(rowsAfterRestore).toEqual(snapshotRows);
    const balanceAfterRestore = registry['packages.getBalance']({ spreadsheet, payload: { student_id: studentId } });
    expect(balanceAfterRestore).toEqual(balanceBefore);

    // 3. Attempt cancel on ambiguous session -> must refuse with AMBIGUOUS_SESSION
    const cancelRes = registry['classes.cancel']({
      spreadsheet,
      payload: { session_id: sessionId, cancellation_reason: 'Trying to cancel ambiguous' },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_amb_cancel',
    });
    expect(cancelRes.success).toBe(false);
    expect(cancelRes.code).toBe('AMBIGUOUS_SESSION');
    expect(cancelRes.message).toContain('duplicate live rows that must be resolved first');

    // Provably unchanged rows and balance
    const rowsAfterCancel = JSON.parse(JSON.stringify(Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId)));
    expect(rowsAfterCancel).toEqual(snapshotRows);
    const balanceAfterCancel = registry['packages.getBalance']({ spreadsheet, payload: { student_id: studentId } });
    expect(balanceAfterCancel).toEqual(balanceBefore);
  });
});
