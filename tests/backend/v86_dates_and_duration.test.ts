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
// @ts-ignore
import ClassService from '../../02-backend/apps-script/classes/ClassService.gs';
import { formatDateDdMmYyyy } from '../../src/lib/dateFormat';
import { RenewalCurrentSummaryStep } from '../../src/domains/packages/RenewalCurrentSummaryStep';
import { RenewalConfirmationStep } from '../../src/domains/packages/RenewalConfirmationStep';
import { AnnualPackageMetricsCard } from '../../src/domains/packages/AnnualPackageMetricsCard';
import { TodayClassesSection } from '../../src/domains/dashboard/TodayClassesSection';
import { getSessionDuration, formatSessionTimeRange } from '../../src/domains/classes/sessionTimeNormalizer';
import { buildDayColumns } from '../../src/domains/calendar/calendarGridBuilder';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';

function installFormatTracker(sheet: any) {
  const colFormats: Record<string, string> = {};
  const origGetRange = sheet.getRange.bind(sheet);
  sheet.getRange = (row: number, col: number, numRows = 1, numCols = 1) => {
    const rng = origGetRange(row, col, numRows, numCols);
    rng.setNumberFormat = (fmt: string) => {
      for (let r = 0; r < numRows; r++) {
        for (let c = 0; c < numCols; c++) {
          colFormats[`${row + r}:${col + c}`] = fmt;
        }
      }
    };
    return rng;
  };
  return colFormats;
}

describe('v86 Item 1: Package start_date, end_date, next_due_date stored as dd/MM/yyyy sheet dates & displayed as DD/MM/YYYY', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_v86' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
    // @ts-ignore
    if (globalThis.__renewalIdempCache) globalThis.__renewalIdempCache = {};
  });

  it('writes real Date objects with dd/MM/yyyy format on create, edit, and cancel sync while returning ISO internally', () => {
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    const formats = installFormatTracker(pkgSheet);

    const stu = callOp('students.create', {
      student_name: 'TEST Student',
      parent_name: 'Parent',
      parent_phone: '9990008601',
      status: 'ACTIVE',
    });
    expect(stu.success).toBe(true);
    const sid = stu.data.student_id;

    // 1. Create package
    const created = callOp('packages.create', {
      student_id: sid,
      plan_type: 'Package',
      classes_purchased: 6,
      start_date: '2026-12-01',
      class_duration: 30,
      schedules: [{ day_of_week: 'TUESDAY', start_time: '16:30', end_time: '17:00' }],
    });
    expect(created.success).toBe(true);
    expect(created.data.start_date).toBe('2026-12-01');
    expect(created.data.end_date).toBe('2027-01-05');
    expect(created.data.next_due_date).toBe('2026-12-08');

    // Sheet row 2 cols 8, 9, 10 (1-based: start_date=8, end_date=9, next_due_date=10)
    const row2 = pkgSheet.rows[1];
    expect(row2[7]).toBeInstanceOf(Date);
    expect(row2[8]).toBeInstanceOf(Date);
    expect(row2[9]).toBeInstanceOf(Date);
    expect(row2[7].getFullYear()).toBe(2026);
    expect(row2[7].getMonth()).toBe(11);
    expect(row2[7].getDate()).toBe(1);
    expect(row2[8].getFullYear()).toBe(2027);
    expect(row2[8].getMonth()).toBe(0);
    expect(row2[8].getDate()).toBe(5);
    expect(formats['2:8']).toBe('dd/MM/yyyy');
    expect(formats['2:9']).toBe('dd/MM/yyyy');
    expect(formats['2:10']).toBe('dd/MM/yyyy');

    // Generate classes & cancel one -> cancel sync updates end_date as Date + dd/MM/yyyy
    const gen = callOp('classes.generateForPackage', { student_id: sid, start_date: '2026-12-01' });
    expect(gen.success).toBe(true);

    const cancelRes = callOp('classes.cancel', {
      session_id: `${sid}__2026-12-08__16:30`,
      cancellation_time: '2026-12-07T10:00:00+05:30',
      cancellation_reason: 'Reschedule',
      deduct_class: false,
    });
    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.replacement_session.schedule_date).toBe('2027-01-12');

    // Sheet end_date must remain a Date object with dd/MM/yyyy format (not ISO string)
    const updatedRow2 = pkgSheet.rows[1];
    expect(updatedRow2[8]).toBeInstanceOf(Date);
    expect(updatedRow2[8].getFullYear()).toBe(2027);
    expect(updatedRow2[8].getMonth()).toBe(0);
    expect(updatedRow2[8].getDate()).toBe(12);
    expect(formats['2:9']).toBe('dd/MM/yyyy');

    // Reads still return ISO internally
    const readBack = PackageRepository.Packages_getByStudentId(spreadsheet, sid);
    expect(readBack[0].end_date).toBe('2027-01-12');
    expect(readBack[0].start_date).toBe('2026-12-01');

    // Edit package also keeps dd/MM/yyyy Date objects
    const editRes = callOp('packages.update', {
      student_id: sid,
      end_date: '2027-01-19',
      next_due_date: '2026-12-15',
    });
    expect(editRes.success).toBe(true);
    expect(pkgSheet.rows[1][8]).toBeInstanceOf(Date);
    expect(pkgSheet.rows[1][9]).toBeInstanceOf(Date);
    expect(pkgSheet.rows[1][8].getDate()).toBe(19);
    expect(pkgSheet.rows[1][9].getDate()).toBe(15);
    expect(formats['2:9']).toBe('dd/MM/yyyy');
    expect(formats['2:10']).toBe('dd/MM/yyyy');
  });

  it('writes real Date objects with dd/MM/yyyy format on package renew', () => {
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    const formats = installFormatTracker(pkgSheet);

    const stu = callOp('students.create', {
      student_name: 'Renew Date Stu',
      parent_name: 'Parent',
      parent_phone: '9990008602',
      status: 'ACTIVE',
    });
    const sid = stu.data.student_id;

    callOp('packages.create', {
      student_id: sid,
      plan_type: 'Package',
      classes_purchased: 4,
      start_date: '2026-11-02',
      class_duration: 30,
      schedules: [{ day_of_week: 'MONDAY', start_time: '16:30', end_time: '17:00' }],
    });

    const ren = callOp('packages.renew', {
      student_id: sid,
      plan_type: 'Package',
      new_classes_purchased: 4,
      currency: 'INR',
      start_date: '2026-12-07',
      end_date: '2026-12-28',
      next_due_date: '2026-12-14',
      class_duration: 30,
      schedules: [{ day_of_week: 'MONDAY', start_time: '16:30', end_time: '17:00' }],
      idempotency_key: 'ren_v86_dates_1',
    });
    expect(ren.success).toBe(true);

    const row3 = pkgSheet.rows[2];
    expect(row3[7]).toBeInstanceOf(Date);
    expect(row3[8]).toBeInstanceOf(Date);
    expect(row3[9]).toBeInstanceOf(Date);
    expect(formats['3:8']).toBe('dd/MM/yyyy');
    expect(formats['3:9']).toBe('dd/MM/yyyy');
    expect(formats['3:10']).toBe('dd/MM/yyyy');
  });

  it('formats package dates as DD/MM/YYYY across renewal and metrics UI components', () => {
    expect(formatDateDdMmYyyy('2026-12-15')).toBe('15/12/2026');
    expect(formatDateDdMmYyyy('15/12/2026')).toBe('15/12/2026');

    const summaryHtml = renderToStaticMarkup(
      React.createElement(RenewalCurrentSummaryStep, {
        summary: {
          student: { student_id: 's1', student_name: 'Test', status: 'ACTIVE' } as any,
          package: { start_date: '2026-12-01', end_date: '2026-12-15', class_duration: 30, plan_type: 'Package' } as any,
          cumulativePurchased: 4,
          cumulativeConsumed: 1,
          availableBalance: 3,
          payments: [{ payment_date: '2026-12-01', amount: 1000, currency: 'INR' } as any],
          schedules: [],
        },
      })
    );
    expect(summaryHtml).toContain('01/12/2026 to 15/12/2026');

    const confirmHtml = renderToStaticMarkup(
      React.createElement(RenewalConfirmationStep, {
        summary: { availableBalance: 3 } as any,
        data: {
          student: { student_id: 's1', student_name: 'Test' } as any,
          plan_type: 'Package',
          class_duration: '30',
          currency: 'INR',
          package_price: '2000',
          per_class: '500',
          new_classes_purchased: '4',
          start_date: '2026-12-16',
          end_date: '2027-01-06',
          next_due_date: '',
          schedules: [],
          payment: { record_payment: false, amount: '', currency: 'INR', in_inr: '', payment_date: '', reference_number: '' },
          confirmed: false,
        },
        onConfirmChange: () => {},
      })
    );
    expect(confirmHtml).toContain('16/12/2026');

    const metricsHtml = renderToStaticMarkup(
      React.createElement(AnnualPackageMetricsCard, {
        currency: 'INR',
        metrics: {
          firstScheduledDate: '2026-12-01',
          projectedLastDate: '2027-11-30',
          yearlyClassCount: 48,
          totalClassesPurchased: 48,
          effectivePerClassRate: 500,
        },
      })
    );
    expect(metricsHtml).toContain('01/12/2026');
    expect(metricsHtml).toContain('30/11/2027');
  });
});

describe('v86 Item 2: Dashboard & Calendar use package class_duration (numeric or text) and backend defaults to package duration', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_v86_dur' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
    ClassService._setPackageRepository(PackageRepository);
  });

  it('uses each session row own duration_minutes (30/40/60) on Dashboard and Calendar without package override', () => {
    const sessWith30: ClassSession = {
      session_id: 's_1',
      student_id: 'stu_30',
      student_name: 'Riya',
      schedule_date: '2026-12-05',
      schedule_time: '16:30',
      start_time: '16:30',
      scheduled_start: '2026-12-05T16:30:00+05:30',
      scheduled_end: '2026-12-05T17:00:00+05:30',
      duration_minutes: 30,
      status: 'SCHEDULED',
      session_status: 'SCHEDULED',
    };
    const sessWith60: ClassSession = { ...sessWith30, session_id: 's_2', duration_minutes: 60 };

    const pkgNum: Package = { student_id: 'stu_30', class_duration: 30, status: 'ACTIVE' } as Package;
    const pkg60: Package = { student_id: 'stu_30', class_duration: 60, status: 'ACTIVE' } as Package;

    expect(getSessionDuration(sessWith30, pkg60)).toBe(30);
    expect(getSessionDuration(sessWith60, pkgNum)).toBe(60);
    expect(formatSessionTimeRange(sessWith30, pkg60)).toBe('4:30 PM – 5:00 PM');

    const dashHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [sessWith30],
        students: [{ student_id: 'stu_30', student_name: 'Riya', status: 'ACTIVE', subject: 'Piano' } as any],
        packages: [pkg60],
        selectedDateKey: '2026-12-05',
        activeTz: 'Asia/Kolkata',
      })
    );
    expect(dashHtml).toContain('4:30 PM');
    expect(dashHtml).toContain('5:00 PM');
    expect(dashHtml).not.toContain('5:30 PM');
    expect(dashHtml).not.toContain('(30 min)');
    expect(dashHtml).not.toContain('(60 min)');

    const cols = buildDayColumns({
      datedSessions: [sessWith30],
      recurringSchedules: [],
      students: [{ student_id: 'stu_30', student_name: 'Riya', status: 'ACTIVE', subject: 'Piano' } as any],
      packages: [pkg60],
      weekDates: ['2026-12-05'],
      activeTz: 'Asia/Kolkata',
    });
    expect(cols[0].events[0].durationMinutes).toBe(30);
    expect(cols[0].events[0].timeRange12.toLowerCase()).toBe('4:30 pm – 5:00 pm');

    // Session's own duration_minutes stays authoritative even across multi-package students
    const multiDashHtml = renderToStaticMarkup(
      React.createElement(TodayClassesSection, {
        classes: [sessWith30],
        students: [{ student_id: 'stu_30', student_name: 'Riya', status: 'ACTIVE', subject: 'Piano' } as any],
        packages: [
          { student_id: 'stu_30', package_id: 'pkg_old', class_duration: 60, status: 'EXPIRED', start_date: '2026-01-01' } as Package,
          { student_id: 'stu_30', package_id: 'pkg_new', class_duration: '40' as any, status: 'ACTIVE', start_date: '2026-12-01' } as Package,
        ],
        selectedDateKey: '2026-12-05',
        activeTz: 'Asia/Kolkata',
      })
    );
    expect(multiDashHtml).toContain('4:30 PM');
    expect(multiDashHtml).toContain('5:00 PM');
    expect(multiDashHtml).not.toContain('5:30 PM');
    expect(multiDashHtml).not.toContain('(30 min)');
  });

  it('uses package duration in dashboard.combined, classes.schedule, and classes.batchSchedule when duration_minutes is omitted', () => {
    const stu = callOp('students.create', {
      student_name: 'Duration 30 Stu',
      parent_name: 'Parent',
      parent_phone: '9990008603',
      status: 'ACTIVE',
    });
    const sid = stu.data.student_id;

    callOp('packages.create', {
      student_id: sid,
      plan_type: 'Package',
      classes_purchased: 4,
      start_date: '2026-12-01',
      class_duration: 30,
      schedules: [{ day_of_week: 'SATURDAY', start_time: '16:30', end_time: '17:00' }],
    });

    const schedRes = callOp('classes.schedule', {
      student_id: sid,
      schedule_date: '2026-12-05',
      schedule_time: '16:30',
    });
    expect(schedRes.success).toBe(true);
    expect(schedRes.data.duration_minutes).toBe(30);
    expect(schedRes.data.scheduled_end).toBe('2026-12-05T17:00:00+05:30');

    const batchRes = callOp('classes.batchSchedule', {
      student_id: sid,
      sessions: [{ schedule_date: '2026-12-12', schedule_time: '16:30' }],
    });
    expect(batchRes.success).toBe(true);
    expect(batchRes.data[0].duration_minutes).toBe(30);
    expect(batchRes.data[0].scheduled_end).toBe('2026-12-12T17:00:00+05:30');

    const dashCombined = callOp('dashboard.combined', {});
    expect(dashCombined.success).toBe(true);
    const stuClasses = dashCombined.data.classes.filter((c: any) => c.student_id === sid);
    expect(stuClasses.length).toBe(2);
    expect(stuClasses[0].duration_minutes).toBe(30);
    expect(stuClasses[1].duration_minutes).toBe(30);
  });
});
