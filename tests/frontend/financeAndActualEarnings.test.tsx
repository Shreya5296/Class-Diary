import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FinanceSummaryCards } from '../../src/domains/finances/FinanceSummaryCards';
import { ActualEarningsCard } from '../../src/domains/finances/ActualEarningsCard';
import { calculateActualMonthlyEarnings, getAvailableEarningsMonthRange, getMonthBounds, stepMonthString } from '../../src/domains/finances/actualEarnings';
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

  it('opens on current month with Rs 0 when current month has no attended classes, blocks stepping forward, and reaches earlier months', () => {
    const classes: ClassSession[] = [
      {
        session_id: 'c_prev', student_id: 's1', schedule_date: '2026-12-15',
        start_time: '10:00', duration_minutes: 60, status: 'Attended',
        session_status: 'COMPLETED', attendance_status: 'Attended',
      },
      {
        session_id: 'c_future', student_id: 's1', schedule_date: '2027-02-05',
        start_time: '10:00', duration_minutes: 60, status: 'Attended',
        session_status: 'COMPLETED', attendance_status: 'Attended',
      },
    ];
    const packages: Package[] = [
      { package_id: 'p1', student_id: 's1', package_name: '8', total_classes: 8, price: 4000, currency: 'INR', start_date: '2026-12-01', status: 'ACTIVE' },
    ];
    const nowMonth = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(new Date());
    const range = getAvailableEarningsMonthRange(classes, '2027-01');
    expect(range).toEqual({ minMonth: '2026-12', maxMonth: '2027-01' });

    const currentRes = calculateActualMonthlyEarnings(classes, packages, [], '2027-01');
    expect(currentRes.amountInr).toBe(0);
    const prevRes = calculateActualMonthlyEarnings(classes, packages, [], '2026-12');
    expect(prevRes.amountInr).toBe(500);

    const html = renderToStaticMarkup(<ActualEarningsCard classes={classes} packages={packages} payments={[]} timeZone="Asia/Kolkata" />);
    const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      .format(new Date(`${nowMonth}-01T00:00:00Z`));
    expect(html).toContain(monthLabel);
    expect(html).toContain('₹0');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*aria-label="Next month"/);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*aria-label="Previous month"/);
  });
});
