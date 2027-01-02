import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentFormFields } from '../../src/domains/finances/PaymentFormFields';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { buildStudentFinancialRecords } from '../../src/domains/finances/studentBalanceCalculator';
import { Package } from '../../src/domains/packages/packageTypes';
import { Payment } from '../../src/domains/payments/paymentTypes';
import { Student } from '../../src/domains/students/studentTypes';

describe('Payment schedule checkbox & Finances implied-rate tooltip', () => {
  const students: Student[] = [
    { student_id: 'STU_DHRUVA', student_name: 'Dhruva', status: 'INACTIVE' },
  ];
  const packages: Package[] = [
    {
      package_id: 'pkg_1',
      student_id: 'STU_DHRUVA',
      student_name: 'Dhruva',
      package_name: 'Per Class',
      plan_type: 'Per Class',
      currency: 'EUR',
      package_price: 170.88,
      per_class: 7.12,
      classes_purchased: 24,
      class_duration: 60,
      class_schedule: 'Fri 6:00 PM',
      start_date: '',
      end_date: '',
      status: 'ACTIVE',
    },
  ];

  it('defaults checkbox on and recomputes N from entered amount', () => {
    const html57 = renderToStaticMarkup(
      <PaymentFormFields
        values={{ student_id: 'STU_DHRUVA', payment_date: '2026-12-30', amount: '57', currency: 'EUR', in_inr: '5625' }}
        errors={{}}
        students={students}
        packages={packages}
        payments={[]}
        onStudentChange={() => {}}
        onValuesChange={() => {}}
      />
    );
    expect(html57).toContain('Schedule 8 classes from this payment (Fri 6:00 PM)');
    expect(html57).toMatch(/type="checkbox"[^>]*checked=""/);

    const html14 = renderToStaticMarkup(
      <PaymentFormFields
        values={{ student_id: 'STU_DHRUVA', payment_date: '2026-12-30', amount: '14.24', currency: 'EUR', in_inr: '1405' }}
        errors={{}}
        students={students}
        packages={packages}
        payments={[]}
        onStudentChange={() => {}}
        onValuesChange={() => {}}
      />
    );
    expect(html14).toContain('Schedule 2 classes from this payment (Fri 6:00 PM)');

    const htmlSmall = renderToStaticMarkup(
      <PaymentFormFields
        values={{ student_id: 'STU_DHRUVA', payment_date: '2026-12-30', amount: '2', currency: 'EUR', in_inr: '200' }}
        errors={{}}
        students={students}
        packages={packages}
        payments={[]}
        onStudentChange={() => {}}
        onValuesChange={() => {}}
      />
    );
    expect(htmlSmall).toContain('Amount does not cover a whole class.');
    expect(htmlSmall).toMatch(/type="checkbox"[^>]*disabled=""/);
  });

  it('renders converted package value INR, per-class INR, no implied-rate text for Dhruva, and leaves INR students unchanged', () => {
    const dhruvaPkg: Package = {
      ...packages[0],
      package_price: 171,
      per_class: 7.125,
    };
    const dhruvaPayments: Payment[] = [
      {
        payment_id: 'pay_1',
        student_id: 'STU_DHRUVA',
        student_name: 'Dhruva',
        amount: 57,
        currency: 'EUR',
        in_inr: 5625,
        payment_date: '2026-12-30',
        payment_method: 'RECORDED',
        status: 'RECORDED',
      },
    ];
    const inrPkg: Package = {
      package_id: 'pkg_inr',
      student_id: 'STU_INR',
      student_name: 'Riya',
      package_name: 'Monthly',
      plan_type: 'Monthly',
      currency: 'INR',
      package_price: 12000,
      per_class: 1000,
      classes_purchased: 12,
      status: 'ACTIVE',
    };
    const inrPay: Payment = {
      payment_id: 'pay_inr',
      student_id: 'STU_INR',
      student_name: 'Riya',
      amount: 6000,
      currency: 'INR',
      in_inr: 6000,
      payment_date: '2026-12-30',
      payment_method: 'RECORDED',
      status: 'RECORDED',
    };

    const records = buildStudentFinancialRecords([dhruvaPkg, inrPkg], [...dhruvaPayments, inrPay]);
    const dhruvaRec = records.find((r) => r.student_id === 'STU_DHRUVA')!;
    expect(dhruvaRec.packageTotalsByCurrency.EUR).toBe(171);
    expect(dhruvaRec.packageInrByCurrency?.EUR).toBe(16875);
    expect(dhruvaRec.perClassRate?.localRate).toBe(7.125);
    expect(Math.round(dhruvaRec.perClassRate?.inrRate || 0)).toBe(703);

    const tableHtml = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(tableHtml).toContain('EUR 171');
    expect(tableHtml).toContain('₹16,875');
    expect(tableHtml).toContain('EUR 7.125');
    expect(tableHtml).toContain('INR 703');
    expect(tableHtml).toContain('EUR 57');
    expect(tableHtml).toContain('≈ ₹5,625');
    expect(tableHtml).not.toContain('implied by');
    expect(tableHtml).not.toContain('approx');
    expect(tableHtml).not.toContain('98.68');

    // INR student remains unchanged
    const inrRec = records.find((r) => r.student_id === 'STU_INR')!;
    expect(inrRec.packageTotalsByCurrency.INR).toBe(12000);
    expect(inrRec.packageInrByCurrency?.INR).toBeUndefined();
    expect(tableHtml).toContain('INR 12,000');
    expect(tableHtml).toContain('INR 1,000');
  });
});
