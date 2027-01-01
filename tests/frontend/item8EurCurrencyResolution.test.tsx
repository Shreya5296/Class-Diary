import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { calculateStudentPerClassRate } from '../../src/domains/finances/packageRateCalculator';
import { buildStudentFinancialRecords } from '../../src/domains/finances/studentBalanceCalculator';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { Package } from '../../src/domains/packages/packageTypes';
import { Payment } from '../../src/domains/payments/paymentTypes';

describe('Item 8: EUR package resolves rate and Total INR cleanly', () => {
  const eurPkg: Package = {
    package_id: 'pkg_eur', student_id: 'STU_010', student_name: 'Dhruva',
    plan_type: 'Per Class', currency: 'EUR', package_price: 171, per_class: 7.12,
    classes_purchased: 24, class_duration: 30, status: 'HOLD', start_date: '', end_date: '',
  };

  it('converts EUR to INR from the student own recorded EUR payment just like AUD', () => {
    const ownEurPay: Payment = {
      payment_id: 'p_eur', student_id: 'STU_010', amount: 171, currency: 'EUR', in_inr: 15390,
      payment_date: '2026-12-01', payment_method: 'BANK_TRANSFER', status: 'RECORDED',
    };
    const rate = calculateStudentPerClassRate('STU_010', [eurPkg], [ownEurPay]);
    expect(rate.hasRate).toBe(true);
    expect(rate.localCurrency).toBe('EUR');
    expect(rate.inrRate).toBeCloseTo(641.25, 2);
  });

  it('shows EUR local rate and No payments yet instead of Not set when no EUR payment exists', () => {
    const records = buildStudentFinancialRecords([eurPkg], []);
    const html = renderToStaticMarkup(<StudentBalanceTable records={records} />);
    expect(html).toContain('EUR 7.125');
    expect(html).toContain('EUR 171');
    expect(html).toContain('No payments yet');
    expect(html).not.toContain('Package Value (INR)');
    expect(html).not.toContain('Not set');
  });
});
