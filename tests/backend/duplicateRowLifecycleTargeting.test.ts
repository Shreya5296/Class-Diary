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
    expect(beforeSessions[0].session_status).toBe('CANCELLED');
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
    expect(cancelRes.data.session_status).toBe('CANCELLED');
    expect(cancelRes.data.cancellation_reason).toBe('Cancelled by tutor');

    // Both rows in datastore must now be CANCELLED (the live row was successfully transitioned)
    const afterSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(afterSessions).toHaveLength(2);
    expect(afterSessions[0].session_status).toBe('CANCELLED');
    expect(afterSessions[0].cancellation_reason).toBe('Old cancel'); // original cancelled row untouched
    expect(afterSessions[1].session_status).toBe('CANCELLED');
    expect(afterSessions[1].cancellation_reason).toBe('Cancelled by tutor'); // live row cancelled!

    // If cancel is called again when all rows are already cancelled, it returns the idempotent already-cancelled response
    const cancelAgainRes = registry['classes.cancel']({
      spreadsheet,
      payload: { session_id: sessionId },
      actorId: 'usr_test',
      verifiedEmail: 'admin@example.com',
      requestId: 'req_cancel_dup_again',
    });
    expect(cancelAgainRes.success).toBe(true);
    expect(cancelAgainRes.data.session_status).toBe('CANCELLED');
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
    expect(attRes.data.attendance_status).toBe('PRESENT');

    const afterSessions = Classes_getAll(spreadsheet).filter((s: any) => s.student_id === studentId);
    expect(afterSessions[0].session_status).toBe('CANCELLED'); // first row remained cancelled
    expect(afterSessions[1].session_status).toBe('COMPLETED'); // second row marked completed
    expect(afterSessions[1].attendance_status).toBe('PRESENT');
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
});
