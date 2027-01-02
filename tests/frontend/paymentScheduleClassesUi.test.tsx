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

  it('computes Package Value implied FX tooltip from payment amount instead of package_price', () => {
    const payments: Payment[] = [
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
    const records = buildStudentFinancialRecords(packages, payments);
    const tableHtml = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(tableHtml).toContain('1 EUR ≈ ₹98.68');
    expect(tableHtml).not.toContain('32.92');
    expect(tableHtml).not.toContain('32.89');
  });
});
