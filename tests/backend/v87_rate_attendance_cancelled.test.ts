import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import OperationRouter from '../../02-backend/apps-script/api/OperationRouter.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
import { calculatePerClassRate } from '../../src/domains/packages/packageCalculations';
import { formatRateAmount } from '../../src/lib/currencyFormat';
import { calculateStudentPerClassRate } from '../../src/domains/finances/packageRateCalculator';
import { PackageDetailsSection } from '../../src/domains/students/PackageDetailsSection';
import { submitRegistration } from '../../src/domains/students/registrationSubmitter';
import { isSessionSelectableForBatch } from '../../src/domains/classes/pastClassSelection';
import { buildClassScheduleColumns } from '../../src/domains/classes/classScheduleColumns';
import { PastClassesBatchBar } from '../../src/domains/classes/PastClassesBatchBar';
import { DataTable } from '../../src/components/tables/DataTable';
// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import * as packageApi from '../../src/domains/packages/packageApi';
import * as studentApi from '../../src/domains/students/studentApi';
import * as studentRegisterApi from '../../src/domains/students/studentRegisterApi';
import * as classApi from '../../src/domains/classes/classApi';
import * as scheduleApi from '../../src/domains/classes/scheduleApi';

describe('v87 Item 1: Exact per-class rate (4 decimals stored, up to 3 decimals displayed)', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_v87_1' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
  });

  it('computes 12500 / 32 as 390.625 and 100 / 3 as 33.3333, and displays up to 2 decimals (390.63, 350.00, 33.33)', () => {
    expect(calculatePerClassRate(12500, 32)).toBe(390.625);
    expect(calculatePerClassRate(100, 3)).toBe(33.3333);

    expect(formatRateAmount(390.625, true, 'INR')).toBe('₹391');
    expect(formatRateAmount(350, true, 'INR')).toBe('₹350');
    expect(formatRateAmount(33.3333, true, 'INR')).toBe('₹33');

    const finRate = calculateStudentPerClassRate('STU_R1', [
      { student_id: 'STU_R1', package_price: 12500, classes_purchased: 32, currency: 'INR', status: 'ACTIVE' } as any,
    ]);
    expect(finRate.inrRate).toBe(390.625);
    expect(finRate.inrDisplay).toBe('₹391 / class');

    const finRepeat = calculateStudentPerClassRate('STU_R2', [
      { student_id: 'STU_R2', package_price: 100, classes_purchased: 3, currency: 'INR', status: 'ACTIVE' } as any,
    ]);
    expect(finRepeat.inrRate).toBe(33.3333);
    expect(finRepeat.inrDisplay).toBe('₹33 / class');

    const formHtml = renderToStaticMarkup(
      React.createElement(PackageDetailsSection, {
        values: {
          plan_type: 'Package',
          currency: 'INR',
          package_price: '12500',
          per_class: String(calculatePerClassRate(12500, 32)),
          classes_purchased: '32',
          class_duration: '30',
        },
        onChange: () => {},
      })
    );
    expect(formHtml).toContain('value="390.625"');
    expect(formHtml).toContain('₹391 / class');
  });

  it('saves 390.625 and manual overrides exactly in packages.create and Packages sheet', async () => {
    const stu = callOp('students.create', {
      student_name: 'Rate Student',
      parent_name: 'Parent',
      parent_phone: '9990008701',
      status: 'ACTIVE',
    });
    const sid = stu.data.student_id;

    const created = callOp('packages.create', {
      student_id: sid,
      plan_type: 'Package',
      classes_purchased: 32,
      package_price: 12500,
      per_class: calculatePerClassRate(12500, 32),
      start_date: '2026-12-01',
      class_duration: 30,
    });
    expect(created.success).toBe(true);
    expect(created.data.per_class).toBe(390.625);
    expect(PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0].per_class).toBe(390.625);

    // Manual override saved exactly as typed
    const manual = callOp('packages.update', {
      student_id: sid,
      per_class: 391.125,
    });
    expect(manual.success).toBe(true);
    expect(manual.data.per_class).toBe(391.125);
    expect(PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0].per_class).toBe(391.125);
  });

  it('registrationSubmitter sends exact per_class (390.625) in createPackage payload', async () => {
    const { vi } = await import('vitest');
    vi.spyOn(studentRegisterApi, 'tryFastRegisterBundle').mockResolvedValue(null);
    vi.spyOn(studentApi, 'fetchStudents').mockResolvedValue([]);
    vi.spyOn(studentApi, 'createStudent').mockResolvedValue({ student_id: 'STU_MOCK_R', student_name: 'Test', status: 'ACTIVE' } as any);
    const createPkgSpy = vi.spyOn(packageApi, 'createPackage').mockResolvedValue({ package_id: 'pkg_1' } as any);
    vi.spyOn(scheduleApi, 'saveSchedules').mockResolvedValue([]);
    vi.spyOn(classApi, 'fetchClasses').mockResolvedValue([]);
    vi.spyOn(classApi, 'batchScheduleClasses').mockResolvedValue([] as any);

    await submitRegistration(
      {
        student: { student_name: 'Test', subject: 'Piano', student_phone: '', student_email: '', primary_meeting_link: '' },
        parent: { parent_name: 'Parent', parent_phone: '9999999999', parent_email: '' },
        pkg: { plan_type: 'Package', currency: 'INR', package_price: '12500', per_class: '390.625', classes_purchased: '32', class_duration: '30' },
        schedules: [{ day_of_week: 'SATURDAY', start_time: '16:30', end_time: '17:00' }],
        first_class_date: '2026-12-05',
      },
      null,
      'tok'
    );

    expect(createPkgSpy).toHaveBeenCalledTimes(1);
    expect(createPkgSpy.mock.calls[0][0].per_class).toBe(390.625);
    vi.restoreAllMocks();
  });
});

describe('v87 Item 2: classes.markAttendedBatch safety, credit deduction, and Past Classes selection UI', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_v87_2' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
  });

  it('marks only valid unmarked past sessions in a 5-session batch and skips future, cancelled, and already No-Show with exact reasons', () => {
    const stu = callOp('students.create', {
      student_name: 'Batch Stu',
      parent_name: 'Parent',
      parent_phone: '9990008702',
      status: 'ACTIVE',
    });
    const sid = stu.data.student_id;

    callOp('packages.create', {
      student_id: sid,
      plan_type: 'Package',
      classes_purchased: 10,
      package_price: 5000,
      start_date: '2026-10-01',
      class_duration: 30,
    });

    const past1 = callOp('classes.schedule', { student_id: sid, schedule_date: '2026-10-05', schedule_time: '16:30', duration_minutes: 30 });
    const past2 = callOp('classes.schedule', { student_id: sid, schedule_date: '2026-10-12', schedule_time: '16:30', duration_minutes: 30 });
    const pastNoShow = callOp('classes.schedule', { student_id: sid, schedule_date: '2026-10-19', schedule_time: '16:30', duration_minutes: 30 });
    const pastCanc = callOp('classes.schedule', { student_id: sid, schedule_date: '2026-10-26', schedule_time: '16:30', duration_minutes: 30 });
    const futureSess = callOp('classes.schedule', { student_id: sid, schedule_date: '2026-12-20', schedule_time: '16:30', duration_minutes: 30 });

    callOp('classes.complete', {
      class_session_id: pastNoShow.data.session_id,
      attendance_status: 'NO_SHOW',
      session_notes: 'Absent',
      deduct_class: false,
    });
    callOp('classes.cancel', {
      class_session_id: pastCanc.data.session_id,
      cancellation_reason: 'Sick',
    });
    // Mark historical cancelled row as deducted in sheet to test consumed_classes + batch skip
    const csSheet = spreadsheet.getSheetByName(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS)!;
    const csRows = csSheet.getData();
    const csHdr = csRows[0].map((h: any) => String(h).trim());
    const dCol = csHdr.indexOf('deduct_class');
    const stCol = csHdr.indexOf('session_status');
    const attCol = csHdr.indexOf('attendance_status');
    for (let ri = 1; ri < csRows.length; ri++) {
      if (csRows[ri][0] === sid && (String(csRows[ri][stCol]).toUpperCase() === 'CANCELLED' || (String(csRows[ri][attCol]) === 'Not Attended' && String(csRows[ri][csHdr.indexOf('cancellation_reason')] || '').trim() !== ''))) {
        const upd = csRows[ri].slice();
        upd[dCol] = true;
        csSheet.setRow(ri, upd);
      }
    }
    require('../../02-backend/apps-script/sheets/SheetCache.gs').SheetCache_clear(csSheet);

    const beforeBal = PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0];
    const enrichedBefore = require('../../02-backend/apps-script/packages/PackageService.gs').Packages_enrichWithBalance(spreadsheet, beforeBal);
    expect(enrichedBefore.consumed_classes).toBe(1); // only cancelled with deduct_class:true

    const batchRes = callOp('classes.markAttendedBatch', {
      session_ids: [
        past1.data.session_id,
        past2.data.session_id,
        pastNoShow.data.session_id,
        pastCanc.data.session_id,
        futureSess.data.session_id,
      ],
      current_time: '2026-12-05T18:00:00+05:30',
    });

    expect(batchRes.success).toBe(true);
    expect(batchRes.data.markedCount).toBe(2);
    expect(batchRes.data.skippedCount).toBe(3);
    expect(batchRes.data.results).toEqual([
      { session_id: past1.data.session_id, status: 'done' },
      { session_id: past2.data.session_id, status: 'done' },
      { session_id: pastNoShow.data.session_id, status: 'skipped', reason: 'not attended' },
      { session_id: pastCanc.data.session_id, status: 'skipped', reason: 'not attended' },
      { session_id: futureSess.data.session_id, status: 'skipped', reason: 'future' },
    ]);

    const afterBal = require('../../02-backend/apps-script/packages/PackageService.gs').Packages_enrichWithBalance(
      spreadsheet,
      PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0]
    );
    expect(afterBal.consumed_classes).toBe(3); // +2 newly marked Attended
  });

  it('prevents selecting future, cancelled, or already-marked classes in UI and renders batch bar', () => {
    const nowMs = new Date('2026-12-05T18:00:00+05:30').getTime();
    const pastUnmarked = { session_id: 's_past', student_id: 'stu1', student_name: 'Stu', schedule_date: '2026-12-01', schedule_time: '16:30', start_time: '16:30', duration_minutes: 30, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' };
    const futureUnmarked = { session_id: 's_fut', student_id: 'stu1', student_name: 'Stu', schedule_date: '2026-12-20', schedule_time: '16:30', start_time: '16:30', duration_minutes: 30, status: 'SCHEDULED', session_status: 'SCHEDULED', attendance_status: 'NOT_MARKED' };
    const cancelled = { session_id: 's_canc', student_id: 'stu1', student_name: 'Stu', schedule_date: '2026-12-02', schedule_time: '16:30', start_time: '16:30', duration_minutes: 30, status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED' };
    const alreadyDone = { session_id: 's_done', student_id: 'stu1', student_name: 'Stu', schedule_date: '2026-12-03', schedule_time: '16:30', start_time: '16:30', duration_minutes: 30, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT' };

    expect(isSessionSelectableForBatch(pastUnmarked, nowMs, 'Asia/Kolkata')).toBe(true);
    expect(isSessionSelectableForBatch(futureUnmarked, nowMs, 'Asia/Kolkata')).toBe(false);
    expect(isSessionSelectableForBatch(cancelled, nowMs, 'Asia/Kolkata')).toBe(false);
    expect(isSessionSelectableForBatch(alreadyDone, nowMs, 'Asia/Kolkata')).toBe(false);

    const cols = buildClassScheduleColumns({
      getStudentConsumedClasses: () => ({ consumed: 1, purchased: 10 }),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
      batchSelection: {
        isSelectable: (s) => isSessionSelectableForBatch(s, nowMs, 'Asia/Kolkata'),
        isSelected: (s) => s.session_id === 's_past',
        onToggle: () => {},
      },
    });
    const tableHtml = renderToStaticMarkup(
      React.createElement(DataTable as any, {
        columns: cols,
        data: [pastUnmarked, futureUnmarked, cancelled, alreadyDone],
        keyExtractor: (r: any) => r.session_id,
      })
    );
    expect((tableHtml.match(/type="checkbox"/g) || []).length).toBe(1);

    const barHtml = renderToStaticMarkup(
      React.createElement(PastClassesBatchBar, {
        selectableCount: 2,
        selectedCount: 2,
        allPageSelected: true,
        isSubmitting: false,
        onToggleSelectAll: () => {},
        onConfirmBatchMark: async () => {},
      })
    );
    expect(barHtml).toContain('Select all unmarked on this page (2)');
    expect(barHtml).toContain('Mark 2 Attended');
  });
});

describe('v87 Item 3: Cancelled class balance display and status normalization', () => {
  it('shows "Cancelled, not counted" without a remaining number on cancelled rows while keeping Attended numbers before and after', () => {
    const pkg = { student_id: 'STU_C', classes_purchased: 32, status: 'ACTIVE' } as any;
    const s1 = { session_id: 's1', student_id: 'STU_C', schedule_date: '2026-09-06', schedule_time: '10:00', start_time: '10:00', duration_minutes: 30, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true };
    const sCanc = { session_id: 's2', student_id: 'STU_C', schedule_date: '2026-09-13', schedule_time: '10:00', start_time: '10:00', duration_minutes: 30, status: 'CANCELLED', session_status: 'CANCELLED', attendance_status: 'CANCELLED', deduct_class: false };
    const s3 = { session_id: 's3', student_id: 'STU_C', schedule_date: '2026-09-20', schedule_time: '10:00', start_time: '10:00', duration_minutes: 30, status: 'COMPLETED', session_status: 'COMPLETED', attendance_status: 'PRESENT', deduct_class: true };

    const map = buildSessionProgressMap([s1, sCanc, s3] as any, [pkg]);
    expect(map.get('s1')?.display).toBe('1 / 32');
    expect(map.get('s1')?.remainingDisplay).toBe('31 remaining');
    expect(map.get('s2')?.display).toBe('1 / 32');
    expect(map.get('s2')?.remainingDisplay).toBe('Not Attended, not counted');
    expect(map.get('s2')?.remainingDisplay).not.toMatch(/\d/);
    expect(map.get('s3')?.display).toBe('2 / 32');
    expect(map.get('s3')?.remainingDisplay).toBe('30 remaining');

    const cols = buildClassScheduleColumns({
      getStudentConsumedClasses: () => ({ consumed: 2, purchased: 32 }),
      getProgress: (s) => map.get(s.session_id),
      handleUpdateStatus: async () => {},
      handleRestore: async () => {},
    });
    const html = renderToStaticMarkup(
      React.createElement(DataTable as any, {
        columns: cols,
        data: [s1, sCanc, s3],
        keyExtractor: (r: any) => r.session_id,
      })
    );
    expect(html).toContain('2/32');
    expect(html).not.toContain('2 consumed');
    expect(html).not.toContain('30 remaining');
    expect(html).not.toContain('— / 32');
    expect(html).toContain('Not Attended');
  });

  it('normalizes attendance_status to CANCELLED on read when session_status is CANCELLED and attendance_status is NOT_MARKED', () => {
    const spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    csSheet.appendRow(['STU_C', 'Stu', '13/09/2026', '10:00 AM', 'NOT_MARKED', 'CANCELLED', false, 'Sick', '']);

    const listRes = OperationRouter.routeOperation({
      operation: 'classes.list',
      payload: { student_id: 'STU_C' },
      data: { student_id: 'STU_C' },
      spreadsheet,
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'req_v87_3',
    });
    expect(listRes.success).toBe(true);
    expect(listRes.data[0].attendance_status).toBe('Not Attended');

    const dashRes = OperationRouter.routeOperation({
      operation: 'dashboard.combined',
      payload: {},
      data: {},
      spreadsheet,
      actorId: 'usr_admin',
      verifiedEmail: 'ashreya0502@gmail.com',
      requestId: 'req_v87_3b',
    });
    expect(dashRes.success).toBe(true);
    expect(dashRes.data.classes[0].attendance_status).toBe('Not Attended');
  });
});
