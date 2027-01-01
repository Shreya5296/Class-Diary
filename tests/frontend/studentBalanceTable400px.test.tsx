import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { StudentBalanceTable } from '../../src/domains/finances/StudentBalanceTable';
import { StudentFinancialRecord } from '../../src/domains/finances/financeTypes';

const sampleRecord: StudentFinancialRecord = {
  student_id: 'STU_005',
  student_name: 'Krishnavi Roy',
  packageTotalsByCurrency: { GBP: 300 },
  paymentTotalsByCurrency: { GBP: 300 },
  paymentCount: 1,
  lastPaymentDate: '2025-01-10',
  recordedInrEquivalent: 31500,
  perClassRate: {
    hasRate: true,
    localCurrency: 'GBP',
    localDisplay: '£10 / class',
    inrDisplay: '₹1,050 / class',
  },
};

describe('Student Balances table word integrity and 400px horizontal scrolling', () => {
  it('enforces an 840px table min-width so columns scroll horizontally instead of compressing into per-character slices', () => {
    const html = renderToStaticMarkup(<StudentBalanceTable records={[sampleRecord]} />);
    expect(html).toContain('min-width:840px');
    expect(html).toContain('balanceTableWrap');

    // Preserves all 6 columns in exact order and removes Package Value (INR)
    expect(html).not.toContain('Package Value (INR)');
    expect(html).toContain('₹31,500');
    const headers = ['Student', 'Per Class Rate', 'Package Value', 'Payments Received', 'Outstanding Balance', 'Payment Activity'];
    let lastIdx = -1;
    for (const h of headers) {
      const idx = html.indexOf(h);
      expect(idx).toBeGreaterThan(lastIdx);
      lastIdx = idx;
    }
  });

  it('keeps words intact (no mid-word breaking) and provides a visible horizontal scrollbar', () => {
    const finCss = fs.readFileSync(path.join(process.cwd(), 'src/domains/finances/financesPage.module.css'), 'utf8');
    expect(finCss).toMatch(/\.balanceTableWrap\s+th,\s*\.balanceTableWrap\s+td\s*\{[^}]*overflow-wrap:\s*normal;[^}]*word-break:\s*normal;[^}]*hyphens:\s*none;/);

    const tablesCss = fs.readFileSync(path.join(process.cwd(), 'src/components/tables/tables.module.css'), 'utf8');
    expect(tablesCss).toMatch(/\.tableScroll\s*\{[^}]*overflow-x:\s*auto;[^}]*scrollbar-width:\s*auto;/);
    expect(tablesCss).toContain('.tableScroll::-webkit-scrollbar');
    expect(tablesCss).toContain('.tableScroll::-webkit-scrollbar-thumb');
  });
});
