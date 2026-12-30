import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FinanceSummaryCards } from '../../src/domains/finances/FinanceSummaryCards';
import { ActualEarningsCard } from '../../src/domains/finances/ActualEarningsCard';
import { calculateActualMonthlyEarnings, getMonthBounds, stepMonthString } from '../../src/domains/finances/actualEarnings';
import { calculateStudentPerClassRate } from '../../src/domains/finances/packageRateCalculator';
import { Payment } from '../../src/domains/payments/paymentTypes';
import { Package } from '../../src/domains/packages/packageTypes';
import { ClassSession } from '../../src/domains/classes/classTypes';

describe('Finances FY Earnings & Actual Earnings Card', () => {
  it('renders Lifetime & Yearly date lines, FY label, and hides 3rd card when rangeType is financial_year', () => {
    const payments: Payment[] = [
      { payment_id: 'p1', student_id: 's1', amount: 10000, currency: 'INR', payment_date: '2026-01-19', status: 'RECORDED' },
      { payment_id: 'p2', student_id: 's2', amount: 25000, currency: 'INR', payment_date: '2026-12-10', status: 'RECORDED' },
    ];

    const defaultHtml = renderToStaticMarkup(
      <FinanceSummaryCards payments={payments} rangeType="month" selectedMonth="2026-12" />
    );
    expect(defaultHtml).toContain('Lifetime Earnings');
    expect(defaultHtml).toContain('Yearly Earnings');
    expect(defaultHtml).not.toContain('Lifetime Earnings (Since start)');
    expect(defaultHtml).not.toContain('Yearly Earnings (This financial year)');
    expect(defaultHtml).toContain('19/01/2026 to today');
    expect(defaultHtml).toContain('Monthly Earnings');
    expect(defaultHtml).toContain('Actual Earnings');

    const fyHtml = renderToStaticMarkup(
      <FinanceSummaryCards payments={payments} rangeType="financial_year" />
    );
    expect(fyHtml).not.toContain('Financial Year Earnings');
    expect(fyHtml).toContain('Yearly Earnings');
    expect(fyHtml).not.toContain('Yearly Earnings (This financial year)');
    expect(fyHtml).toContain('Actual Earnings');

    const emptyHtml = renderToStaticMarkup(<FinanceSummaryCards payments={[]} />);
    expect(emptyHtml).toContain('No earnings yet');
  });

  it('computes Actual Earnings only for attended sessions, selects package by session date, and excludes missing inrRate', () => {
    const packages: Package[] = [
      {
        package_id: 'pkg-old', student_id: 's-saieesh', package_name: 'Old',
        total_classes: 10, price: 5000, currency: 'INR', start_date: '2026-10-01', end_date: '2026-12-31', status: 'EXPIRED',
      },
      {
        package_id: 'pkg-new', student_id: 's-saieesh', package_name: 'New',
        total_classes: 10, price: 8000, currency: 'INR', start_date: '2027-01-01', end_date: '2027-03-31', status: 'ACTIVE',
      },
      {
        package_id: 'pkg-future', student_id: 's-samvid', package_name: 'Future',
        total_classes: 10, price: 6000, currency: 'INR', start_date: '2027-01-04', status: 'ACTIVE',
      },
      {
        package_id: 'pkg-eur', student_id: 's-dhruva', package_name: 'EUR',
        total_classes: 10, price: 100, currency: 'EUR', start_date: '2026-12-01', status: 'ACTIVE',
      },
    ];

    const classes: ClassSession[] = [
      // Attended in Dec 2026 -> uses pkg-old (500/class), not pkg-new (800/class)
      {
        session_id: 'c1', student_id: 's-saieesh', schedule_date: '2026-12-10',
        start_time: '10:00', duration_minutes: 60, status: 'Attended',
        session_status: 'COMPLETED', attendance_status: 'PRESENT',
      },
      // ABSENT + COMPLETED must NOT count
      {
        session_id: 'c2', student_id: 's-saieesh', schedule_date: '2026-12-12',
        start_time: '10:00', duration_minutes: 60, status: 'Not Attended',
        session_status: 'COMPLETED', attendance_status: 'ABSENT',
      },
      // Samvid only has a 2027-01-04 package -> excluded in Dec 2026
      {
        session_id: 'c3', student_id: 's-samvid', schedule_date: '2026-12-15',
        start_time: '10:00', duration_minutes: 60, status: 'Attended',
        session_status: 'COMPLETED', attendance_status: 'PRESENT',
      },
      // Dhruva EUR with no payment -> inrRate null -> excluded
      {
        session_id: 'c4', student_id: 's-dhruva', schedule_date: '2026-12-18',
        start_time: '10:00', duration_minutes: 60, status: 'Attended',
        session_status: 'COMPLETED', attendance_status: 'PRESENT',
      },
    ];

    expect(calculateStudentPerClassRate('s-saieesh', packages, [], classes, '2026-12-10').inrRate).toBe(500);
    expect(calculateStudentPerClassRate('s-samvid', packages, [], classes, '2026-12-15').hasRate).toBe(false);

    const res = calculateActualMonthlyEarnings(classes, packages, [], '2026-12');
    expect(res.amountInr).toBe(500);
    expect(res.attendedCount).toBe(3);
    expect(res.excludedNoPackageCount).toBe(1);
    expect(res.excludedNoInrRateCount).toBe(1);
  });

  it('steps months and computes month bounds accurately, and renders ActualEarningsCard', () => {
    expect(getMonthBounds('2026-12')).toEqual({ startDate: '2026-12-01', endDate: '2026-12-31' });
    expect(stepMonthString('2026-12', -1)).toBe('2026-11');
    expect(stepMonthString('2026-12', 1)).toBe('2027-01');

    const html = renderToStaticMarkup(<ActualEarningsCard classes={[]} packages={[]} payments={[]} />);
    expect(html).toContain('Actual Earnings');
    expect(html).toContain('aria-label="Previous month"');
    expect(html).toContain('aria-label="Next month"');
  });
});
