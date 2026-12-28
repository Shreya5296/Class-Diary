import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StudentFinancialSummaryCard } from '../../src/domains/students/StudentFinancialSummaryCard';
import { buildStudentFinancialRecords } from '../../src/domains/finances/studentBalanceCalculator';
import { submitRegistration } from '../../src/domains/students/registrationSubmitter';
import * as studentRegisterApi from '../../src/domains/students/studentRegisterApi';
import * as studentApi from '../../src/domains/students/studentApi';
import * as packageApi from '../../src/domains/packages/packageApi';
import { AppDataContext } from '../../src/context/AppDataContext';

describe('Student financial summary consistency & client-side create guard', () => {
  it('profile summary matches Finances page even when dashboardData.outstandingByStudent is stale', () => {
    const packages = [
      { package_id: 'pkg_1', student_id: 'STU_99', student_name: 'Mira', currency: 'INR', package_price: 12000, classes_purchased: 12, status: 'ACTIVE' },
    ] as any[];
    const payments = [
      { payment_id: 'pay_1', student_id: 'STU_99', student_name: 'Mira', currency: 'INR', amount: 12000, in_inr: 12000, payment_date: '2026-12-27', status: 'RECORDED' },
    ] as any[];
    const staleOutstanding = {
      STU_99: [{ currency: 'INR', totalPayable: 12000, totalPaid: 0, outstanding: 12000, availableCredit: 0, isReliable: true }],
    };

    const financeRec = buildStudentFinancialRecords(packages, payments, undefined, []).find((r) => r.student_id === 'STU_99')!;
    expect(financeRec.packageTotalsByCurrency.INR).toBe(12000);
    expect(financeRec.paymentTotalsByCurrency.INR).toBe(12000);

    const mockCtx: any = {
      dashboardData: { students: [], packages, payments, classes: [], schedules: [], outstandingByStudent: staleOutstanding },
      financesData: { summary: { totalInvoiced: 12000, totalCollected: 12000, totalOutstanding: 0, currency: 'INR' }, packages, payments },
    };

    const html = renderToString(
      React.createElement(
        AppDataContext.Provider,
        { value: mockCtx },
        React.createElement(StudentFinancialSummaryCard, {
          studentId: 'STU_99',
          sharedData: { packages, payments, classes: [], loading: false },
        })
      )
    );

    expect(html).toContain('Total Payments Received');
    expect(html).toContain('₹12,000');
    expect(html).toContain('NIL');
    expect(html).toContain('Settled');
    expect(html).not.toContain('Payment due');
  });

  it('submitRegistration blocks all API calls when parent_name is blank', async () => {
    const regSpy = vi.spyOn(studentRegisterApi, 'tryFastRegisterBundle');
    const createStuSpy = vi.spyOn(studentApi, 'createStudent');
    const createPkgSpy = vi.spyOn(packageApi, 'createPackage');

    await expect(
      submitRegistration({
        student: { student_name: 'Valid Name', subject: 'Math', student_phone: '', student_email: '' },
        parent: { parent_name: '   ', parent_phone: '9876543210', parent_email: '' },
        pkg: { plan_type: 'Package', currency: 'INR', package_price: '5000', per_class: '1000', classes_purchased: '5', class_duration: '60' },
        schedules: [],
        first_class_date: '2027-01-10',
      }, null, 'tok')
    ).rejects.toThrow('Student name, parent name, and parent phone are required.');

    expect(regSpy).not.toHaveBeenCalled();
    expect(createStuSpy).not.toHaveBeenCalled();
    expect(createPkgSpy).not.toHaveBeenCalled();
  });
});
