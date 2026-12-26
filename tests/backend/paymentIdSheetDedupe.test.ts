import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const PaymentService = require('../../02-backend/apps-script/payments/PaymentService.gs');
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');

function createMockSheet(name: string, rows: any[][]) {
  const sheet: any = {
    name,
    rows: rows.map((r) => [...r]),
    backgrounds: rows.map((r) => r.map(() => '#FFFFFF')),
    getName: () => name,
    getLastRow: () => sheet.rows.length,
    getLastColumn: () => (sheet.rows[0] ? sheet.rows[0].length : 0),
    getData: () => sheet.rows,
    getDataRange: () => ({
      getValues: () => sheet.rows.map((r: any[]) => [...r]),
      getBackgrounds: () => sheet.backgrounds.map((r: string[]) => [...r]),
      setBackgrounds: (bgs: string[][]) => { sheet.backgrounds = bgs.map((r) => [...r]); }
    }),
    getRange: (row: number, col: number, numRows = 1, numCols = 1) => ({
      getValues: () => {
        const out: any[][] = [];
        for (let r = 0; r < numRows; r++) {
          const src = sheet.rows[row - 1 + r] || [];
          const line: any[] = [];
          for (let c = 0; c < numCols; c++) {
            line.push(src[col - 1 + c] !== undefined ? src[col - 1 + c] : '');
          }
          out.push(line);
        }
        return out;
      },
      setValues: (vals: any[][]) => {
        for (let r = 0; r < vals.length; r++) {
          const targetIdx = row - 1 + r;
          while (sheet.rows.length <= targetIdx) sheet.rows.push([]);
          for (let c = 0; c < vals[r].length; c++) {
            sheet.rows[targetIdx][col - 1 + c] = vals[r][c];
          }
        }
      },
      setBackgrounds: () => {}
    }),
    appendRow: (row: any[]) => {
      sheet.rows.push([...row]);
    },
    deleteRow: (rowNum: number) => {
      if (rowNum <= 1) throw new Error('Cannot delete header');
      sheet.rows.splice(rowNum - 1, 1);
    }
  };
  return sheet;
}

function createMockSpreadsheet(initialPaymentsRows: any[][]) {
  const sheets: Record<string, any> = {
    Payments: createMockSheet('Payments', initialPaymentsRows),
    Students: createMockSheet('Students', [
      ['student_id', 'student_name'],
      ['STU_001', 'Seerat'],
      ['STU_002', 'Aarav']
    ]),
    Packages: createMockSheet('Packages', [
      ['student_id', 'student_name', 'package_price', 'currency']
    ])
  };
  return {
    getSheetByName: (n: string) => sheets[n] || null,
    _sheets: sheets
  };
}

describe('payment_id sheet-based deduplication & migration', () => {
  beforeEach(() => {
    // @ts-ignore
    globalThis.__mockPropertiesStore = {};
    // @ts-ignore
    globalThis.__paymentMemoryCache = {};
    // @ts-ignore
    globalThis.PropertiesService = {
      getScriptProperties: () => ({
        getProperty: (k: string) => (globalThis as any).__mockPropertiesStore[k] || null,
        setProperty: (k: string, v: string) => { (globalThis as any).__mockPropertiesStore[k] = String(v); },
        deleteProperty: (k: string) => { delete (globalThis as any).__mockPropertiesStore[k]; },
        getProperties: () => ({ ...(globalThis as any).__mockPropertiesStore })
      })
    };
  });

  it('appends payment_id into 7th column without writing any payment_idemp_* Script Property', () => {
    const ss = createMockSpreadsheet([
      ['student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr']
    ]);

    const res = PaymentService.Payments_record(ss, {
      student_id: 'STU_001',
      student_name: 'Seerat',
      payment_date: '2026-12-26',
      amount: 5000,
      currency: 'INR',
      idempotency_key: 'test_key_01'
    }, { role: 'admin' });

    expect(res.success).toBe(true);
    expect(res.data.payment_id).toBe('pay_k_test_key_01');

    const paySheet = ss.getSheetByName('Payments');
    expect(paySheet.rows[0]).toEqual(SheetRegistry.SHEET_SCHEMAS.Payments);
    expect(paySheet.rows.length).toBe(2);
    expect(paySheet.rows[1][6]).toBe('pay_k_test_key_01');

    const propKeys = Object.keys((globalThis as any).__mockPropertiesStore);
    expect(propKeys.filter((k) => k.startsWith('payment_idemp_'))).toEqual([]);
  });

  it('returns idempotentRetry for duplicate key and IDEMPOTENCY_CONFLICT for altered payload', () => {
    const ss = createMockSpreadsheet([
      SheetRegistry.SHEET_SCHEMAS.Payments
    ]);

    const first = PaymentService.Payments_record(ss, {
      student_id: 'STU_001',
      student_name: 'Seerat',
      payment_date: '2026-12-26',
      amount: 5000,
      currency: 'INR',
      idempotency_key: 'dup_key_01'
    }, { role: 'admin' });
    expect(first.success).toBe(true);

    const retry = PaymentService.Payments_record(ss, {
      student_id: 'STU_001',
      student_name: 'Seerat',
      payment_date: '2026-12-26',
      amount: 5000,
      currency: 'INR',
      idempotency_key: 'dup_key_01'
    }, { role: 'admin' });
    expect(retry.success).toBe(true);
    expect(retry.meta?.idempotentRetry).toBe(true);
    expect(ss.getSheetByName('Payments').rows.length).toBe(2);

    const conflict = PaymentService.Payments_record(ss, {
      student_id: 'STU_001',
      student_name: 'Seerat',
      payment_date: '2026-12-26',
      amount: 9999,
      currency: 'INR',
      idempotency_key: 'dup_key_01'
    }, { role: 'admin' });
    expect(conflict.success).toBe(false);
    expect(conflict.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(ss.getSheetByName('Payments').rows.length).toBe(2);
  });

  it('voids the exact row matching payment_id even when identical amount/date rows exist', () => {
    const ss = createMockSpreadsheet([
      SheetRegistry.SHEET_SCHEMAS.Payments,
      ['STU_001', 'Seerat', '2026-12-26', 1000, 'INR', 1000, 'pay_keep'],
      ['STU_001', 'Seerat', '2026-12-26', 1000, 'INR', 1000, 'pay_delete']
    ]);

    const voidRes = PaymentService.Payments_void(ss, {
      payment_id: 'pay_delete',
      void_reason: 'Test cleanup'
    }, { role: 'admin' });

    expect(voidRes.success).toBe(true);
    const paySheet = ss.getSheetByName('Payments');
    expect(paySheet.rows.length).toBe(2);
    expect(paySheet.rows[1][6]).toBe('pay_keep');
  });

  it('migrates only 1-to-1 SUCCESS non-ZZ markers, deletes only payment_idemp_*, preserves dec23d_* keys', () => {
    const ss = createMockSpreadsheet([
      ['student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr'],
      ['STU_001', 'Seerat', '2026-11-01', 5000, 'INR', 5000],
      ['STU_002', 'Aarav', '2026-11-02', 100, 'AUD', 5500],
      ['STU_002', 'Aarav', '2026-11-02', 100, 'AUD', 5500],
      ['STU_001', 'ZZ Smoke Test', '2026-11-03', 1, 'INR', 1]
    ]);

    const store = (globalThis as any).__mockPropertiesStore;
    store['dec23d_wrong_makeups_cleaned_v1'] = 'true';
    store['dec23d_wrong_makeups_cleanup_log_v1'] = '[]';
    store['ADMIN_TOKEN_SECRET'] = 'keep-me';

    // Exact 1-to-1 match -> should migrate
    store['payment_idemp_exact'] = JSON.stringify({
      payment_id: 'pay_exact_1',
      student_id: 'STU_001',
      student_name: 'Seerat',
      payment_date: '2026-11-01',
      amount: 5000,
      currency: 'INR',
      outcome: 'SUCCESS'
    });
    // Ambiguous (matches 2 rows) -> leave empty and list
    store['payment_idemp_ambig'] = JSON.stringify({
      payment_id: 'pay_ambig_1',
      student_id: 'STU_002',
      student_name: 'Aarav',
      payment_date: '2026-11-02',
      amount: 100,
      currency: 'AUD',
      outcome: 'SUCCESS'
    });
    // Unmatched (no matching row) -> leave empty and list
    store['payment_idemp_unmatched'] = JSON.stringify({
      payment_id: 'pay_miss_1',
      student_id: 'STU_999',
      student_name: 'Ghost',
      payment_date: '2026-10-01',
      amount: 999,
      currency: 'INR',
      outcome: 'SUCCESS'
    });
    // ZZ student -> skip
    store['payment_idemp_zz'] = JSON.stringify({
      payment_id: 'pay_zz_1',
      student_id: 'STU_001',
      student_name: 'ZZ Smoke Test',
      payment_date: '2026-11-03',
      amount: 1,
      currency: 'INR',
      outcome: 'SUCCESS'
    });
    // Non-SUCCESS outcome -> skip
    store['payment_idemp_started'] = JSON.stringify({
      payment_id: 'pay_started_1',
      student_id: 'STU_001',
      student_name: 'Seerat',
      payment_date: '2026-11-01',
      amount: 5000,
      currency: 'INR',
      status: 'STARTED'
    });

    const res = PaymentService.migratePaymentIdsToSheet(ss);
    expect(res.success).toBe(true);
    expect(res.data.headerBefore).toEqual(['student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr']);
    expect(res.data.headerAfter).toEqual(['student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr', 'payment_id']);
    expect(res.data.migratedCount).toBe(1);
    expect(res.data.unmatchedMarkers).toHaveLength(1);
    expect(res.data.unmatchedMarkers[0].key).toBe('payment_idemp_unmatched');
    expect(res.data.ambiguousMarkers).toHaveLength(1);
    expect(res.data.ambiguousMarkers[0].key).toBe('payment_idemp_ambig');
    expect(res.data.skippedMarkers).toHaveLength(2);
    expect(res.data.deletedPropertiesCount).toBe(5);
    expect(res.data.remainingPropertyKeys).toEqual([
      'ADMIN_TOKEN_SECRET',
      'dec23d_wrong_makeups_cleaned_v1',
      'dec23d_wrong_makeups_cleanup_log_v1'
    ]);

    const paySheet = ss.getSheetByName('Payments');
    expect(paySheet.rows[1][6]).toBe('pay_exact_1');
    expect(paySheet.rows[2][6]).toBe('');
    expect(paySheet.rows[3][6]).toBe('');
    expect(paySheet.rows[4][6]).toBe('');
  });
});
