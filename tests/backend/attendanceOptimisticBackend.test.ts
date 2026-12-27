import { describe, it, expect, beforeEach, afterEach } from 'vitest';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import LockManager from '../../02-backend/apps-script/sheets/LockManager.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import ClassHandlers from '../../02-backend/apps-script/classes/ClassHandlers.gs';
// @ts-ignore
import IdentityVerifier from '../../02-backend/apps-script/auth/IdentityVerifier.gs';
// @ts-ignore
import AdminAuthorization from '../../02-backend/apps-script/auth/AdminAuthorization.gs';
// @ts-ignore
import SpreadsheetProvider from '../../02-backend/apps-script/sheets/SpreadsheetProvider.gs';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

function makeHandlers() {
  const ops: Record<string, (ctx: any) => any> = {};
  ClassHandlers.registerClassOperations({
    registerOperation: (name: string, fn: (ctx: any) => any) => { ops[name] = fn; },
  });
  return ops;
}

describe('Attendance optimistic save backend fixes', () => {
  const actor = { actorId: 'admin', email: 'ashreya0502@gmail.com' };
  let ss: MockSpreadsheet;
  let stuId: string;
  let ops: Record<string, (ctx: any) => any>;

  beforeEach(() => {
    ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    (globalThis as any).LockService = {
      getScriptLock: () => ({ tryLock: () => true, waitLock: () => true, releaseLock: () => {}, hasLock: () => true }),
    };
    ClassService._setLockManager?.(LockManager);
    ops = makeHandlers();

    const stu = StudentService.Students_create(ss, {
      student_name: 'Opt Student', parent_name: 'Parent', parent_phone: '9876501111', status: 'ACTIVE',
    }, actor).data;
    stuId = stu.student_id;
    PackageService.Packages_create(ss, {
      student_id: stuId, plan_type: 'Package', classes_purchased: 5, currency: 'INR',
      start_date: '2026-12-01', end_date: '2026-12-29', class_schedule: 'Tue - 5:00 PM',
    }, actor);
    for (const d of ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']) {
      ClassService.Classes_schedule(ss, { student_id: stuId, schedule_date: d, schedule_time: '17:00' }, actor);
    }
  });

  it('repeated identical Not Attended classes.recordAttendance returns success, does not rewrite, and creates no second make-up row', () => {
    const allBefore = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId);
    const target = allBefore[0];
    const csSheet = ss.getSheetByName('ClassSessions');

    const first = ops['classes.recordAttendance']({
      spreadsheet: ss,
      payload: {
        session_id: target.session_id,
        outcome: 'Not Attended',
        attendance_status: 'Not Attended',
        deduct_class: false,
        session_notes: 'Missed class',
      },
      actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'r1',
    });
    expect(first.success).toBe(true);
    expect(first.data.replacement_session?.is_makeup).toBe(true);
    const countAfterFirst = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId).length;
    expect(countAfterFirst).toBe(allBefore.length + 1);

    let writeCalls = 0;
    const origGetRange = csSheet.getRange.bind(csSheet);
    csSheet.getRange = (...args: any[]) => {
      const r = origGetRange(...args);
      const origSetValues = r.setValues.bind(r);
      r.setValues = (v: any) => { writeCalls++; return origSetValues(v); };
      return r;
    };

    const second = ops['classes.recordAttendance']({
      spreadsheet: ss,
      payload: {
        session_id: target.session_id,
        outcome: 'Not Attended',
        attendance_status: 'Not Attended',
        deduct_class: false,
        session_notes: 'Missed class',
      },
      actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'r2',
    });
    expect(second.success).toBe(true);
    expect(second.data.session_status).toBe('COMPLETED');
    expect(second.data.attendance_status).toBe('Not Attended');
    expect(second.data.deduct_class).toBe(false);
    expect(second.data.replacement_session).toBeUndefined();
    expect(writeCalls).toBe(0);
    const countAfterSecond = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId).length;
    expect(countAfterSecond).toBe(countAfterFirst);
  });

  it('keeps CONFLICT result for a row already marked Not Attended with a cancellation_reason', () => {
    const target = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId)[0];
    const cancelled = ClassService.Classes_cancel(ss, {
      session_id: target.session_id, cancellation_reason: 'Student unwell',
    }, actor);
    expect(cancelled.success).toBe(true);

    const retryComplete = ops['classes.recordAttendance']({
      spreadsheet: ss,
      payload: {
        session_id: target.session_id,
        outcome: 'Not Attended',
        attendance_status: 'Not Attended',
        deduct_class: false,
        session_notes: 'Should conflict',
      },
      actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'r3',
    });
    expect(retryComplete.success).toBe(false);
    expect(retryComplete.code).toBe('CONFLICT');
  });

  it('materialize: true creates one row and marks it within one execution', () => {
    const countBefore = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId).length;
    const res = ops['classes.recordAttendance']({
      spreadsheet: ss,
      payload: {
        session_id: `rec_${stuId}_2026-12-10`,
        materialize: true,
        student_id: stuId,
        student_name: 'Opt Student',
        schedule_date: '2026-12-10',
        schedule_time: '16:00',
        scheduled_start: '2026-12-10T16:00:00+05:30',
        scheduled_end: '2026-12-10T17:00:00+05:30',
        duration_minutes: 60,
        topic: 'Piano Session',
        outcome: 'Attended',
        attendance_status: 'Attended',
        session_notes: 'Completed lesson',
        current_time: '2026-12-10T18:00:00+05:30',
      },
      actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'r4',
    });
    expect(res.success).toBe(true);
    expect(res.data.session_status).toBe('COMPLETED');
    expect(res.data.attendance_status).toBe('Attended');
    expect(res.data.deduct_class).toBe(true);
    expect(res.data.session_notes).toBe('Completed lesson');
    const afterRows = ClassRepository.Classes_getAll(ss).filter((c: any) => c.student_id === stuId);
    expect(afterRows.length).toBe(countBefore + 1);
    const created = afterRows.find((c: any) => c.schedule_date === '2026-12-10' && c.schedule_time === '16:00');
    expect(created).toBeTruthy();
    expect(created.session_status).toBe('COMPLETED');
    expect(created.attendance_status).toBe('Attended');
  });

  it('non-materializing missing session still returns RECORD_NOT_FOUND, and conflicting materialize returns SCHEDULING_CONFLICT', () => {
    const missing = ops['classes.recordAttendance']({
      spreadsheet: ss,
      payload: { session_id: 'rec_missing_2026-12-11', outcome: 'Attended', attendance_status: 'Attended', session_notes: 'Hi' },
      actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'r5',
    });
    expect(missing.success).toBe(false);
    expect(missing.code).toBe('RECORD_NOT_FOUND');

    const conflict = ops['classes.recordAttendance']({
      spreadsheet: ss,
      payload: {
        session_id: `rec_${stuId}_2026-12-08`,
        materialize: true,
        student_id: stuId,
        student_name: 'Opt Student',
        schedule_date: '2026-12-08',
        schedule_time: '17:00',
        scheduled_start: '2026-12-08T17:00:00+05:30',
        scheduled_end: '2026-12-08T18:00:00+05:30',
        duration_minutes: 60,
        topic: 'Duplicate Slot',
        outcome: 'Attended',
        attendance_status: 'Attended',
        session_notes: 'Dup',
        current_time: '2026-12-09T10:00:00+05:30',
      },
      actorId: actor.actorId, verifiedEmail: actor.email, requestId: 'r6',
    });
    expect(conflict.success).toBe(false);
    expect(conflict.code).toBe('SCHEDULING_CONFLICT');
  });

  describe('PropertiesService caching across auth and spreadsheet provider', () => {
    const origProps = (globalThis as any).PropertiesService;
    const origSsApp = (globalThis as any).SpreadsheetApp;

    afterEach(() => {
      (globalThis as any).PropertiesService = origProps;
      (globalThis as any).SpreadsheetApp = origSsApp;
      delete (globalThis as any).__cdScriptPropsSvc;
      delete (globalThis as any).__cdScriptProps;
      SpreadsheetProvider.setMockSpreadsheet(null);
    });

    it('calls getScriptProperties at most once per execution across IdentityVerifier, AdminAuthorization, and SpreadsheetProvider', () => {
      let getScriptPropsCalls = 0;
      const store: Record<string, string> = {
        ADMIN_AUTH_KEY: 'secret-key-xyz',
        ADMIN_EMAILS: 'ashreya0502@gmail.com,teacher@example.com',
        SPREADSHEET_ID: 'sheet_123',
      };
      delete (globalThis as any).__cdScriptPropsSvc;
      delete (globalThis as any).__cdScriptProps;
      (globalThis as any).PropertiesService = {
        getScriptProperties: () => {
          getScriptPropsCalls++;
          return { getProperty: (k: string) => store[k] || null };
        },
      };
      (globalThis as any).SpreadsheetApp = {
        openById: () => ss,
        getActiveSpreadsheet: () => ss,
      };
      SpreadsheetProvider.setMockSpreadsheet(null);

      expect(AdminAuthorization.getAdminAllowlist()).toEqual(['ashreya0502@gmail.com', 'teacher@example.com']);
      expect(AdminAuthorization.getAdminAllowlist()).toEqual(['ashreya0502@gmail.com', 'teacher@example.com']);
      IdentityVerifier.verifyIdentityToken('invalid.token.here');
      IdentityVerifier.verifyIdentityToken('invalid.token.two');
      expect(SpreadsheetProvider.getSpreadsheet()).toBe(ss);
      expect(SpreadsheetProvider.getSpreadsheet()).toBe(ss);

      expect(getScriptPropsCalls).toBe(1);
    });
  });
});
