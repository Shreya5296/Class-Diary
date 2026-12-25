import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { calculateStudentOutstanding } from '../../src/domains/finances/studentOutstanding';
import { buildStudentFinancialRecords } from '../../src/domains/finances/studentBalanceCalculator';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { StudentFinancialCardView } from '../../src/domains/students/StudentFinancialCardView';
import { formatDeletePaymentsSummary } from '../../src/domains/students/deleteStudentMessage';
import { checkOverpayment } from '../../src/domains/finances/overpaymentCheck';
import { PaymentFormFields } from '../../src/domains/finances/PaymentFormFields';
import { resolveStoredExchangeRateInfo } from '../../src/domains/finances/paymentIdempotencyState';
import { MonthCalendarView } from '../../src/domains/calendar/MonthCalendarView';
import { ScheduleExtraClassModal } from '../../src/domains/calendar/ScheduleExtraClassModal';
import { PackageList } from '../../src/domains/packages/PackageList';
import { AuthContext } from '../../src/auth/AuthProvider';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';
// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
// @ts-ignore
import StudentService from '../../02-backend/apps-script/students/StudentService.gs';
// @ts-ignore
import PaymentService from '../../02-backend/apps-script/payments/PaymentService.gs';
// @ts-ignore
import PaymentRepository from '../../02-backend/apps-script/payments/PaymentRepository.gs';

describe('Dec 25 batch: Items 1-7 regression tests', () => {
  it('Item 1: Foreign-currency payment on INR package reconciles identically on Finances and Profile', () => {
    const pkgs: any[] = [{
      package_id: 'p1', student_id: 'S_FX', student_name: 'Aria',
      package_price: 8000, currency: 'INR', status: 'ACTIVE',
    }];
    const pays: any[] = [
      { payment_id: 'pay1', student_id: 'S_FX', student_name: 'Aria', amount: 8000, currency: 'INR', in_inr: 8000, payment_date: '2026-12-01', status: 'RECORDED' },
      { payment_id: 'pay2', student_id: 'S_FX', student_name: 'Aria', amount: 100, currency: 'AUD', in_inr: 5000, payment_date: '2026-12-25', status: 'RECORDED' },
    ];

    const balances = calculateStudentOutstanding(pkgs, pays, 'S_FX');
    expect(balances).toHaveLength(1);
    expect(balances[0]).toMatchObject({ currency: 'INR', totalPayable: 8000, totalPaid: 13000, outstanding: 0, availableCredit: 5000, isReliable: true });

    const records = buildStudentFinancialRecords(pkgs, pays);
    const finHtml = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(finHtml).toContain('INR 8,000');
    expect(finHtml).toContain('INR 13,000');
    expect(finHtml).toContain('INR 5,000 credit');
    expect(finHtml).not.toContain('AUD 100 credit');

    const profileHtml = renderToStaticMarkup(<StudentFinancialCardView balances={balances} />);
    expect(profileHtml).toContain('₹8,000');
    expect(profileHtml).toContain('₹13,000');
    expect(profileHtml).toContain('₹5,000 credit');
    expect(profileHtml).not.toContain('(AUD)');
  });

  it('Item 2: Delete student payment summary totals INR equivalents instead of adding foreign amounts', () => {
    expect(formatDeletePaymentsSummary([
      { currency: 'INR', amount: 8000, in_inr: 8000 },
      { currency: 'AUD', amount: 100, in_inr: 5000 },
    ])).toBe('₹13,000');

    // When a foreign payment lacks in_inr, list each currency separately instead of summing
    expect(formatDeletePaymentsSummary([
      { currency: 'INR', amount: 8000, in_inr: 8000 },
      { currency: 'AUD', amount: 100 },
    ])).toBe('₹8,000 + A$100');
  });

  it('Item 3: New payments write payment_date in DD/MM/YYYY format matching ClassSessions', () => {
    const ss = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(ss, SheetRegistry, '1.0.0');
    const actor = { actorId: 'a', email: 'ashreya0502@gmail.com' };
    const stu = StudentService.Students_create(ss, {
      student_name: 'Date Pay Stu', parent_name: 'P', parent_phone: '9876500111', status: 'ACTIVE',
    }, actor).data;

    const res = PaymentService.Payments_record(ss, {
      student_id: stu.student_id, amount: 2500, currency: 'INR', payment_date: '2026-12-25', idempotency_key: 'pay_date_dmy_001',
    }, actor);
    expect(res.success).toBe(true);

    const paySheet = ss.getSheetByName('Payments');
    const rows = paySheet.getData();
    const hdr = rows[0];
    const dateIdx = hdr.indexOf('payment_date');
    expect(rows[1][dateIdx]).toBe('25/12/2026');

    // Updates also preserve DD/MM/YYYY
    PaymentRepository.Payments_update(ss, { student_id: stu.student_id, amount: 2500, payment_date: '2026-12-25' }, { payment_date: '2026-12-28' });
    expect(paySheet.getData()[1][dateIdx]).toBe('28/12/2026');
  });

  it('Item 4: Month calendar day badge counts every class shown including external Bambinos chips', () => {
    const html = renderToStaticMarkup(
      <MonthCalendarView
        yearMonthStr="2026-11"
        sessions={[
          { session_id: 's1', student_id: 'S1', student_name: 'A', schedule_date: '2026-11-30', schedule_time: '10:00', status: 'SCHEDULED', session_status: 'SCHEDULED' } as any,
          { session_id: 's2', student_id: 'S2', student_name: 'B', schedule_date: '2026-11-30', schedule_time: '11:00', status: 'SCHEDULED', session_status: 'SCHEDULED' } as any,
        ]}
        students={[{ student_id: 'S1', student_name: 'A' } as any, { student_id: 'S2', student_name: 'B' } as any]}
        externalEvents={Array.from({ length: 5 }, (_, i) => ({
          calendar_id: 'ext_1', calendar_name: 'Bambinos', colour_key: 'teal', uid: `u_${i}`,
          summary: `Ext ${i}`, date_key: '2026-11-30', start_time: `1${i + 2}:00`, end_time: `1${i + 2}:30`,
          start_utc: `2026-11-30T0${i + 6}:30:00Z`, end_utc: `2026-11-30T0${i + 7}:00:00Z`, duration_minutes: 30, all_day: false,
        }))}
        onSelectDate={() => {}}
      />
    );
    expect(html).toContain('7 classes<');
    expect(html).not.toContain('2 classes<');
  });

  it('Item 5: Schedule picker offers inactive students with Inactive label', () => {
    const html = renderToStaticMarkup(
      <ScheduleExtraClassModal
        isOpen onClose={() => {}} onScheduled={() => {}}
        students={[
          { student_id: 'S_ACT', student_name: 'Tara', status: 'ACTIVE' } as any,
          { student_id: 'S_INACT', student_name: 'Rohan', status: 'INACTIVE' } as any,
        ]}
        packages={[{ package_id: 'P1', student_id: 'S_INACT', classes_purchased: 1, status: 'ACTIVE' } as any]}
        classes={[]}
        initialDate="2026-12-26"
      />
    );
    expect(html).toContain('Tara (S_ACT)');
    expect(html).toContain('Rohan (S_INACT) — Inactive');
  });

  it('Item 6: Foreign payment shows rate helper and checks overpayment in package currency after conversion', () => {
    const pkgs: any[] = [{ package_id: 'p1', student_id: 'S_INR', package_price: 8000, currency: 'INR', status: 'ACTIVE' }];
    const priorPays: any[] = [
      { payment_id: 'p_other', student_id: 'S_OTHER', amount: 100, currency: 'AUD', in_inr: 5000, payment_date: '2026-12-20', status: 'RECORDED' },
    ];
    // Falls back to latest rate across the currency when the student has no prior foreign payment
    expect(resolveStoredExchangeRateInfo('S_INR', 'AUD', priorPays)).toEqual({ rate: 50, source: 'currency' });

    const html = renderToStaticMarkup(
      <PaymentFormFields
        values={{ student_id: 'S_INR', payment_date: '2026-12-25', amount: '100', currency: 'AUD', in_inr: '5000' }}
        errors={{}}
        students={[{ student_id: 'S_INR', student_name: 'Ananya', status: 'ACTIVE' } as any]}
        payments={priorPays}
        onStudentChange={() => {}}
        onValuesChange={() => {}}
      />
    );
    expect(html).toContain('Last rate used: 1 AUD = ₹50 (editable)');

    // Paying A$100 (= ₹5,000) against ₹8,000 outstanding is NOT an overpayment
    const notOver = checkOverpayment(100, 'AUD', 'S_INR', pkgs, priorPays, 5000);
    expect(notOver.isOverpayment).toBe(false);

    // Paying A$100 (= ₹5,000) against ₹3,000 outstanding warns in INR (Rs 2,000 more than Rs 3,000)
    const paysWithPartial = [...priorPays, { payment_id: 'p_inr', student_id: 'S_INR', amount: 5000, currency: 'INR', in_inr: 5000, status: 'RECORDED' } as any];
    const isOver = checkOverpayment(100, 'AUD', 'S_INR', pkgs, paysWithPartial, 5000);
    expect(isOver.isOverpayment).toBe(true);
    expect(isOver.currency).toBe('INR');
    expect(isOver.warningMessage).toBe('This is Rs 2,000 more than the outstanding Rs 3,000. Save anyway?');
  });

  it('Item 7: PackageList rate column computes from sessions (₹532 for 188) instead of stale stored 189 (₹529)', () => {
    const pkg: any = {
      package_id: 'pkgrow_10', student_id: 'STU_007', student_name: 'Rehaan',
      plan_type: 'Yearly', currency: 'INR', package_price: 100000, classes_purchased: 189, total_classes: 189,
      start_date: '2026-04-06', end_date: '2027-02-28', class_duration: 60,
      class_schedule: 'Mon - 6:30 PM, Tue - 6:30 PM, Wed - 6:30 PM, Fri - 6:30 PM', status: 'ACTIVE',
    };
    const sessions: any[] = Array.from({ length: 188 }, (_, i) => ({
      session_id: `r_${i}`, student_id: 'STU_007', package_id: 'pkgrow_10',
      schedule_date: '2026-05-01', schedule_time: '18:30', status: 'COMPLETED', session_status: 'COMPLETED', deduct_class: true,
    }));
    const html = renderToStaticMarkup(
      <AuthContext.Provider value={{
        status: 'authenticated', user: { email: 'admin@example.com', name: 'Admin', isAdmin: true },
        token: 'tok', errorMessage: null, signInWithToken: async () => true, signOut: () => {},
        setError: () => {}, updateDisplayName: () => {},
      }}>
        <PackageList studentId="STU_007" sharedData={{ packages: [pkg], classes: sessions, loading: false }} />
      </AuthContext.Provider>
    );
    expect(html).toContain('₹532');
    expect(html).not.toContain('₹529');
  });
});
