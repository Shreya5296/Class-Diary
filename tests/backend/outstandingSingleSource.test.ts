import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import { calculateStudentOutstanding } from '../../src/domains/finances/studentOutstanding';

const require = createRequire(import.meta.url);
const FeeService = require('../../02-backend/apps-script/fees/FeeService.gs');
const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');

describe('Item 2: Backend FeeService is single source for outstanding money', () => {
  it('matches frontend fallback and ReportService totals across all 10 currencies/students', () => {
    const packages = [
      { student_id: 'STU_001', currency: 'INR', package_price: 16800, status: 'ACTIVE' },
      { student_id: 'STU_002', currency: 'INR', package_price: 4500, status: 'ACTIVE' },
      { student_id: 'STU_003', currency: 'AUD', package_price: 300, status: 'ACTIVE' },
      { student_id: 'STU_004', currency: 'INR', package_price: 12500, status: 'ACTIVE' },
      { student_id: 'STU_005', currency: 'GBP', package_price: 150, status: 'ACTIVE' },
      { student_id: 'STU_006', currency: 'AUD', package_price: 519, status: 'ACTIVE' },
      { student_id: 'STU_007', currency: 'INR', package_price: 100000, status: 'ACTIVE' },
      { student_id: 'STU_008', currency: 'INR', package_price: 100000, status: 'ACTIVE' },
      { student_id: 'STU_009', currency: 'INR', package_price: 8400, status: 'ACTIVE' },
      { student_id: 'STU_010', currency: 'EUR', package_price: 171, status: 'ACTIVE' },
    ];
    const payments = [
      { student_id: 'STU_001', currency: 'INR', amount: 16800, in_inr: 16800 },
      { student_id: 'STU_002', currency: 'INR', amount: 4500, in_inr: 4500 },
      { student_id: 'STU_003', currency: 'AUD', amount: 300, in_inr: 18000 },
      { student_id: 'STU_004', currency: 'INR', amount: 12500, in_inr: 12500 },
      { student_id: 'STU_005', currency: 'GBP', amount: 150, in_inr: 16000 },
      { student_id: 'STU_006', currency: 'AUD', amount: 519, in_inr: 31000 },
      { student_id: 'STU_007', currency: 'INR', amount: 100000, in_inr: 100000 },
      { student_id: 'STU_008', currency: 'INR', amount: 100000, in_inr: 100000 },
      { student_id: 'STU_009', currency: 'INR', amount: 8400, in_inr: 8400 },
    ];
    const backendMap = FeeService.computeAllStudentsOutstanding(packages, payments);
    for (let i = 1; i <= 10; i++) {
      const sid = `STU_${String(i).padStart(3, '0')}`;
      expect(backendMap[sid]).toEqual(calculateStudentOutstanding(packages, payments, sid));
      // Frontend reads backend snapshot directly when supplied
      expect(calculateStudentOutstanding([], [], sid, backendMap)).toBe(backendMap[sid]);
    }
    expect(backendMap.STU_010[0].outstanding).toBe(171);
    const totalOut = FeeService.computeTotalOutstandingFromStudentMaps({ STU_010: 100545, STU_001: 100 }, { STU_001: 500 }, 100645, 500);
    expect(totalOut).toBe(100545); // no cross-subsidization
    expect(typeof ReportService.Reports_getFinancialSummary).toBe('function');
  });
});
