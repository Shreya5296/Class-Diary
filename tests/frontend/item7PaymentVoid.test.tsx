import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { isPaymentVoided, markPaymentVoidInList } from '../../src/domains/payments/paymentVoidAction';
import { PaymentList } from '../../src/domains/payments/PaymentList';
import { FinancialHistoryTable } from '../../src/domains/finances/FinancialHistoryTable';
import { Payment } from '../../src/domains/payments/paymentTypes';

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth: () => ({ token: null }) }));

describe('Item 7: Payment void UI keeps voided rows visible with Voided badge', () => {
  const sample: Payment[] = [
    { payment_id: 'p1', student_id: 'STU_001', student_name: 'Aarav', amount: 5000, currency: 'INR', in_inr: 5000, payment_date: '2026-12-10', payment_method: 'UPI', status: 'RECORDED', payment_status: 'RECORDED' },
    { payment_id: 'p2', student_id: 'STU_001', student_name: 'Aarav', amount: 3000, currency: 'INR', in_inr: 3000, payment_date: '2026-12-12', payment_method: 'UPI', status: 'VOID', payment_status: 'VOID' },
  ];

  it('marks payment as VOID without removing it from list', () => {
    const next = markPaymentVoidInList(sample, sample[0], 'Duplicate entry');
    expect(next).toHaveLength(2);
    expect(isPaymentVoided(next[0])).toBe(true);
    expect(next[0].void_reason).toBe('Duplicate entry');
  });

  it('renders Void button for active payments and Voided badge for voided payments', () => {
    const stuHtml = renderToStaticMarkup(<PaymentList studentId="STU_001" sharedData={{ payments: sample, loading: false }} />);
    expect(stuHtml).toContain('Void');
    expect(stuHtml).toContain('Voided');
    expect(stuHtml).toContain('3,000');

    const finHtml = renderToStaticMarkup(<FinancialHistoryTable payments={sample} />);
    expect(finHtml).toContain('Void');
    expect(finHtml).toContain('Voided');
    expect(finHtml).toContain('3,000');
  });
});
