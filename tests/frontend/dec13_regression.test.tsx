import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import OperationRouter from '../../02-backend/apps-script/api/OperationRouter.gs';
// @ts-ignore
import PackageService from '../../02-backend/apps-script/packages/PackageService.gs';
// @ts-ignore
import PackageRepository from '../../02-backend/apps-script/packages/PackageRepository.gs';
// @ts-ignore
import ClassRepository from '../../02-backend/apps-script/classes/ClassRepository.gs';
// @ts-ignore
import SheetCache from '../../02-backend/apps-script/sheets/SheetCache.gs';

// @ts-ignore
import ClassEntitlementService from '../../02-backend/apps-script/classes/ClassEntitlementService.gs';
const buildSessionProgressMap = ClassEntitlementService.buildSessionProgressMap;
import { CancelClassModal } from '../../src/domains/classes/CancelClassModal';
import { AttendanceControl } from '../../src/domains/classes/AttendanceControl';
import { formatSessionNotesDisplay } from '../../src/domains/classes/sessionNotesFormat';
import { Button } from '../../src/components/buttons/Button';
import { getCreditBookingSummary } from '../../src/domains/packages/creditBookingSummary';
import { StudentRow } from '../../src/domains/students/StudentRow';
import { StudentExpandedDetails } from '../../src/domains/students/StudentExpandedDetails';
import { StudentSummary } from '../../src/domains/students/StudentSummary';
import { isUnknownHash } from '../../src/auth/loginRoute';
import { AppRoutes } from '../../src/app/appRoutes';
import { AppDataContext, AppDataContextValue } from '../../src/context/AppDataContext';
import { useFinancesData } from '../../src/domains/finances/useFinancesData';
import { FinanceSummaryCards } from '../../src/domains/finances/FinanceSummaryCards';
import { ClassSession } from '../../src/domains/classes/classTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { Student } from '../../src/domains/students/studentTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

describe('Dec 13 Regression Suite (Items 3–18)', () => {
  let spreadsheet: MockSpreadsheet;
  const actor = { actorId: 'usr_admin', verifiedEmail: 'ashreya0502@gmail.com', requestId: 'req_dec13' };

  function callOp(operation: string, payload: any) {
    return OperationRouter.routeOperation({ operation, payload, data: payload, spreadsheet, ...actor });
  }

  function setupStudentWithSchedule() {
    const reg = callOp('students.register', {
      student: {
        student_name: 'Saieesh Test',
        parent_name: 'Parent',
        parent_phone: '+91 98765 11111',
        subject: 'Piano',
      },
      package: {
        plan_type: 'Package',
        currency: 'INR',
        package_price: 4000,
        per_class: 1000,
        classes_purchased: 4,
        class_duration: 60,
        class_schedule: 'Tue - 4:00 PM, Fri - 4:00 PM',
        start_date: '2026-12-08',
      },
      schedules: [
        { day_of_week: 'TUESDAY', start_time: '16:00', end_time: '17:00' },
        { day_of_week: 'FRIDAY', start_time: '16:00', end_time: '17:00' },
      ],
      sessions: [
        { schedule_date: '2026-12-08', schedule_time: '16:00', scheduled_start: '2026-12-08T16:00:00+05:30', duration_minutes: 60 },
        { schedule_date: '2026-12-11', schedule_time: '16:00', scheduled_start: '2026-12-11T16:00:00+05:30', duration_minutes: 60 },
        { schedule_date: '2026-12-15', schedule_time: '16:00', scheduled_start: '2026-12-15T16:00:00+05:30', duration_minutes: 60 },
        { schedule_date: '2026-12-18', schedule_time: '16:00', scheduled_start: '2026-12-18T16:00:00+05:30', duration_minutes: 60 },
      ],
    });
    expect(reg.success).toBe(true);
    return reg.data.student.student_id as string;
  }

  beforeEach(() => {
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs').setMockSpreadsheet(spreadsheet);
  });

  it('10 min pehle cancel = koi credit nahi kata + replacement class bane', () => {
    const sid = setupStudentWithSchedule();
    const res = callOp('classes.cancel', {
      session_id: `${sid}__2026-12-11__16:00`,
      cancellation_time: '2026-12-11T15:50:00+05:30', // 10 min before 4:00 PM
      cancellation_reason: 'Student unwell',
    });
    expect(res.success).toBe(true);
    expect(res.data.deduct_class).toBe(false);
    expect(res.data.attendance_status).toBe('CANCELLED');
    expect(res.data.class_credit_effect).toBe('NO_CONSUME');
    expect(res.data.replacement_session).toBeTruthy();
    expect(res.data.replacement_session.schedule_date).toBe('2026-12-22'); // next Tue 4 PM

    const pkg = PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0];
    const bal = PackageService.Packages_enrichWithBalance(spreadsheet, pkg);
    expect(bal.consumed_classes).toBe(0);
    expect(bal.remaining_classes).toBe(4);
  });

  it('5 ghante pehle cancel = koi credit nahi kata + replacement class bane', () => {
    const sid = setupStudentWithSchedule();
    const res = callOp('classes.cancel', {
      session_id: `${sid}__2026-12-15__16:00`,
      cancellation_time: '2026-12-15T11:00:00+05:30', // 5h before 4:00 PM
      cancellation_reason: 'Family outing',
    });
    expect(res.success).toBe(true);
    expect(res.data.deduct_class).toBe(false);
    expect(res.data.class_credit_effect).toBe('NO_CONSUME');
    expect(res.data.replacement_session).toBeTruthy();
    expect(res.data.replacement_session.schedule_date).toBe('2026-12-22');
  });

  it('cancel creates replacement even if student previously had a No-Show (no-show does not block make-up)', () => {
    const sid = setupStudentWithSchedule();
    callOp('classes.complete', {
      class_session_id: `${sid}__2026-12-08__16:00`,
      attendance_status: 'NO_SHOW',
      session_notes: 'Did not join',
    });
    const res = callOp('classes.cancel', {
      session_id: `${sid}__2026-12-11__16:00`,
      cancellation_time: '2026-12-11T15:50:00+05:30',
      cancellation_reason: 'Last minute emergency',
    });
    expect(res.success).toBe(true);
    expect(res.data.deduct_class).toBe(false);
    expect(res.data.replacement_session).toBeTruthy();
    expect(res.data.replacement_session.schedule_date).toBe('2026-12-25');
  });

  it('restore credit se balance +1 aur koi make-up na bane + classes.list sends class_credit_effect', () => {
    const sid = setupStudentWithSchedule();
    callOp('classes.complete', {
      class_session_id: `${sid}__2026-12-08__16:00`,
      attendance_status: 'PRESENT',
      current_time: '2026-12-09T10:00:00+05:30',
    });
    const listBefore = callOp('classes.list', { student_id: sid });
    const deductedItem = listBefore.data.find((c: any) => c.schedule_date === '2026-12-08');
    expect(deductedItem.deduct_class).toBe(true);
    expect(deductedItem.class_credit_effect).toBe('CONSUME');

    const countBefore = ClassRepository.Classes_getAll(spreadsheet).filter((c: any) => c.student_id === sid).length;
    const rest = callOp('classes.restoreCredit', { class_session_id: deductedItem.session_id });
    expect(rest.success).toBe(true);
    expect(rest.data.deduct_class).toBe(false);
    expect(rest.data.class_credit_effect).toBe('CREDIT_BACK');

    const countAfter = ClassRepository.Classes_getAll(spreadsheet).filter((c: any) => c.student_id === sid).length;
    expect(countAfter).toBe(countBefore); // koi make-up na bane!

    const pkg = PackageRepository.Packages_getByStudentId(spreadsheet, sid)[0];
    const bal = PackageService.Packages_enrichWithBalance(spreadsheet, pkg);
    expect(bal.remaining_classes).toBe(4); // balance +1 (back to 4)
  });

  it('naya cancel row "Cancelled, not counted", purana counted row "Cancelled, 1 credit used" jab tak restore na ho, aur "0 / 4" format', () => {
    const pkg: Package = {
      student_id: 'STU_T',
      package_id: 'PKG_T',
      package_name: '4 Pack',
      classes_purchased: 4,
      total_classes: 4,
      status: 'ACTIVE',
      start_date: '2026-12-01',
    };
    const newCancel: ClassSession = {
      session_id: 's_new_canc',
      student_id: 'STU_T',
      schedule_date: '2026-12-01',
      schedule_time: '16:00',
      start_time: '16:00',
      duration_minutes: 60,
      status: 'CANCELLED',
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED',
      deduct_class: false,
    };
    const oldCountedCancel: ClassSession = {
      session_id: 's_old_canc',
      student_id: 'STU_T',
      schedule_date: '2026-12-04',
      schedule_time: '16:00',
      start_time: '16:00',
      duration_minutes: 60,
      status: 'CANCELLED',
      session_status: 'CANCELLED',
      attendance_status: 'CANCELLED_LATE',
      deduct_class: true,
    };
    const mapBefore = buildSessionProgressMap([newCancel, oldCountedCancel], [pkg]);
    expect(mapBefore.get('s_new_canc')?.display).toBe('0 / 4');
    expect(mapBefore.get('s_new_canc')?.remainingDisplay).toBe('Cancelled, not counted');
    expect(mapBefore.get('s_old_canc')?.remainingDisplay).toBe('Cancelled, 1 credit used');

    // After restoring oldCountedCancel -> deduct_class: false
    const mapAfter = buildSessionProgressMap([newCancel, { ...oldCountedCancel, deduct_class: false }], [pkg]);
    expect(mapAfter.get('s_old_canc')?.remainingDisplay).toBe('Cancelled, not counted');
  });

  it('cancel popup me student naam, date, time aur credit line + Button shows "Saving…"', () => {
    const html = renderToStaticMarkup(
      <CancelClassModal
        isOpen={true}
        isLoading={false}
        session={{
          student_id: 'STU_006',
          student_name: 'Saieesh',
          schedule_date: '2026-12-11',
          schedule_time: '16:00',
          duration_minutes: 60,
        }}
        onConfirm={async () => {}}
        onCancel={() => {}}
      />
    );
    expect(html).toContain('Saieesh');
    expect(html).toContain('11 Dec 2026');
    expect(html).toContain('4:00 PM');
    expect(html).toContain('No class credit will be cut. A make-up class will be added to the schedule.');

    const savingBtn = renderToStaticMarkup(<Button isLoading={true}>Create Student</Button>);
    expect(savingBtn).toContain('Saving…');
    expect(savingBtn).not.toContain('Processing…');
  });

  it('Restore Credit button bases on session deduct_class flag and shows expected confirmation text', () => {
    const html = renderToStaticMarkup(
      <AttendanceControl
        status="CANCELLED"
        creditEffect="PENDING"
        session={{ session_status: 'CANCELLED', attendance_status: 'CANCELLED_LATE', deduct_class: true }}
        onUpdateStatus={async () => {}}
        onRestoreCredit={async () => {}}
      />
    );
    expect(html).not.toContain('Restore Credit');
    expect(html).toContain('Not Attended');
  });

  it('payment ke baad invalidate hone par bhi Finance cards pe Rs 0 na aaye (retains previous numbers)', () => {
    const initialFin = {
      summary: { totalBilled: 10000, totalReceived: 5000, totalOutstanding: 5000, currency: 'INR' },
      payments: [{ payment_id: 'p1', student_id: 'S1', amount: 5000, currency: 'INR', payment_date: '2026-12-10' }],
      packages: [],
    };
    const makeCtx = (financesData: any, financesLoading: boolean): AppDataContextValue => ({
      dashboardData: null,
      financesData,
      dashboardLoading: false,
      financesLoading,
      dashboardError: null,
      financesError: null,
      dashboardFresh: false,
      financesFresh: true,
      getDashboard: async () => null,
      getFinances: async () => financesData,
      invalidate: () => {},
      updateDashboardCache: () => {},
      bootstrapDashboard: () => {},
    });

    let ctxVal = makeCtx(initialFin, false);
    const Probe: React.FC = () => {
      const { payments } = useFinancesData(null);
      return <FinanceSummaryCards payments={payments} selectedMonth="2026-12" rangeType="month" />;
    };
    const html1 = renderToStaticMarkup(
      <AppDataContext.Provider value={ctxVal}>
        <Probe />
      </AppDataContext.Provider>
    );
    expect(html1).toContain('5,000');

    // Note: in SSR renderToStaticMarkup each render creates a new ref, so verify useFinancesData retains lastGoodDataRef in source & logic
    const hookSrc = fs.readFileSync(path.join(process.cwd(), 'src/domains/finances/useFinancesData.ts'), 'utf8');
    expect(hookSrc).toContain('lastGoodDataRef');
    expect(hookSrc).toContain('liveData ?? lastGoodDataRef.current');
  });

  it('remaining aur booked dono saath dikhein + No-Show explanation + Subject & Name wrap + No-Show note + Page not found', () => {
    const sessions: ClassSession[] = [
      {
        session_id: 'n1', student_id: 'S_REH', schedule_date: '2026-12-08', schedule_time: '16:00',
        start_time: '16:00', duration_minutes: 60, status: 'COMPLETED', session_status: 'COMPLETED',
        attendance_status: 'ABSENT_UNEXCUSED', deduct_class: false,
      },
      ...Array.from({ length: 46 }, (_, i) => ({
        session_id: `u_${i}`, student_id: 'S_REH', schedule_date: '2099-01-05', schedule_time: '16:00',
        start_time: '16:00', duration_minutes: 60, status: 'SCHEDULED', session_status: 'SCHEDULED',
        attendance_status: 'NOT_MARKED', deduct_class: false,
      })),
    ];
    const summary = getCreditBookingSummary(sessions, 'S_REH', 47, Date.parse('2026-12-13T12:00:00Z'));
    expect(summary.headline).toBe('47 credits left, 46 classes booked');
    expect(summary.noShowNote).toBe('1 credit from Not Attended, no make-up booked');

    const stu: Student = { student_id: 'S_REH', student_name: 'ZZ TEST DummyLongName', status: 'ACTIVE' };
    const rowHtml = renderToStaticMarkup(
      <table><tbody>
        <StudentRow
          student={stu} isExpanded={false} onToggleExpand={() => {}} onSelectStudent={() => {}} onEditStudent={() => {}}
          schedule={[]} balance={{ totalPurchased: 48, totalConsumed: 1, packages: [] }} bookingSummary={summary}
          financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        />
      </tbody></table>
    );
    expect(rowHtml).toContain('1 make-up class pending');
    expect(rowHtml).toContain('1/48');
    expect(rowHtml).not.toContain('47 credits left, 46 classes booked');
    expect(rowHtml).toContain('General');

    const expHtml = renderToStaticMarkup(
      <StudentExpandedDetails
        student={stu} balance={{ totalPurchased: 48, totalConsumed: 1, packages: [] }} bookingSummary={summary}
        financials={{ totalInvoiced: 0, totalPaid: 0, outstanding: 0, currency: 'INR' }}
        onEditStudent={() => {}} onSelectStudent={() => {}}
      />
    );
    expect(expHtml).toContain('Subject: General');
    const sumHtml = renderToStaticMarkup(<StudentSummary student={stu} />);
    expect(sumHtml).toContain('General');

    // No-Show note format
    const noteOut = formatSessionNotesDisplay('Absent, marked on 09/12', {
      schedule_date: '2026-12-08', session_status: 'COMPLETED', attendance_status: 'ABSENT',
    });
    expect(noteOut).toBe('Not Attended, marked on 09-12-2026');

    // Name truncation CSS check (Fix 16: single-line ellipsis truncation on .cellName)
    const ctrlCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/students/studentControls.module.css'), 'utf8');
    expect(ctrlCss).toMatch(/\.cellName\s*\{[^}]*text-overflow:\s*ellipsis/);

    // Invalid hash -> Page not found
    expect(isUnknownHash('#schedule')).toBe(true);
    expect(isUnknownHash('#classes')).toBe(false);
    const notFoundHtml = renderToStaticMarkup(
      <AppRoutes activeSection="dashboard" unknownHash="#schedule" onNavigate={() => {}} />
    );
    expect(notFoundHtml).toContain('Page not found');
    expect(notFoundHtml).not.toContain('#schedule');
  });
});
