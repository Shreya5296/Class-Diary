import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/mockSpreadsheet';

const require = createRequire(import.meta.url);
const RowReader = require('../../02-backend/apps-script/sheets/RowReader.gs');
const HeaderMapper = require('../../02-backend/apps-script/sheets/HeaderMapper.gs');
const SheetRowColorService = require('../../02-backend/apps-script/sheets/SheetRowColorService.gs');
const ExternalCalendarRepository = require('../../02-backend/apps-script/externalCalendar/ExternalCalendarRepository.gs');
const PaymentService = require('../../02-backend/apps-script/payments/PaymentService.gs');
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');

describe('Performance & final storage leak fixes', () => {
  let ss: any;

  beforeEach(() => {
    ss = new MockSpreadsheet();
    SpreadsheetProvider.setMockSpreadsheet(ss);
    // @ts-ignore
    globalThis.__mockPropertiesStore = {};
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

  it('Item 1: binary search readRecordsByDateWindow reads only matching slice of sorted ClassSessions', () => {
    const cs = ss.insertSheet('ClassSessions');
    cs.appendRow(['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes']);
    const dates = ['2026-01-19', '2026-02-10', '2026-03-15', '2026-06-01', '2026-12-01', '2026-12-15', '2026-12-26', '2027-02-01', '2027-05-26'];
    for (const d of dates) cs.appendRow(['S1', 'Seerat', d, '10:00', 'PRESENT', 'COMPLETED', true, '', '']);

    const win = RowReader.readRecordsByDateWindow(cs, HeaderMapper, 'schedule_date', '2026-12-01', '2026-12-31');
    expect(win.totalDataRows).toBe(9);
    expect(win.rowsRead).toBe(3);
    expect(win.firstRow).toBe(6);
    expect(win.lastRow).toBe(8);
    expect(win.records.map((r: any) => r.schedule_date)).toEqual(['2026-12-01', '2026-12-15', '2026-12-26']);
  });

  it('Item 2: recolorPaymentsForStudent batches backgrounds in ONE setBackgrounds call', () => {
    const pay = ss.insertSheet('Payments');
    pay.appendRow(['student_id', 'student_name', 'payment_date', 'amount', 'currency', 'in_inr', 'payment_id']);
    pay.appendRow(['S1', 'Saieesh', '2026-07-08', 141, 'AUD', '', 'p1']);
    pay.appendRow(['S1', 'Saieesh', '2026-09-02', 126, 'AUD', '', 'p2']);
    pay.appendRow(['S1', 'Saieesh', '2026-10-20', 126, 'AUD', '', 'p3']);
    const pkg = ss.insertSheet('Packages');
    pkg.appendRow(['student_id', 'student_name', 'plan_type', 'currency', 'package_price', 'per_class', 'classes_purchased', 'start_date', 'end_date', 'next_due_date', 'class_duration', 'class_schedule']);
    pkg.appendRow(['S1', 'Saieesh', 'Per Class', 'AUD', 393, 131, 3, '2026-07-01', '', '', 60, '']);

    let setBgSingleCalls = 0;
    let setBgBatchCalls = 0;
    const origGetRange = pay.getRange.bind(pay);
    pay.getRange = (...args: any[]) => {
      const rng = origGetRange(...args);
      const origSingle = rng.setBackground?.bind(rng);
      const origBatch = rng.setBackgrounds?.bind(rng);
      rng.setBackground = (c: any) => { setBgSingleCalls++; return origSingle?.(c); };
      rng.setBackgrounds = (c: any) => { setBgBatchCalls++; return origBatch?.(c); };
      return rng;
    };

    const colored = SheetRowColorService.recolorPaymentsForStudent(ss, 'S1');
    expect(colored).toBe(3);
    expect(setBgSingleCalls).toBe(0);
    expect(setBgBatchCalls).toBe(1);
    expect(pay.getRange(2, 1, 3, 1).getBackgrounds().map((r: string[]) => r[0])).toEqual(['#dcfce7', '#dcfce7', '#dcfce7']);
  });

  it('Item 3: ExtCalRepo_replaceEventsBatch writes only the target calendar block without touching others', () => {
    const evSheet = ss.insertSheet('ExternalCalendarEvents');
    evSheet.appendRow(['calendar_id', 'uid', 'summary', 'description', 'start_utc', 'end_utc', 'all_day', 'date_key', 'start_time', 'end_time', 'duration_minutes', 'synced_at']);
    evSheet.appendRow(['cal_A', 'u1', 'Keep A1', '', '', '', 0, "'2026-12-26", "'10:00", "'11:00", 60, '']);
    evSheet.appendRow(['cal_B', 'b1', 'Old B1', '', '', '', 0, "'2026-12-26", "'12:00", "'13:00", 60, '']);
    evSheet.appendRow(['cal_B', 'b2', 'Old B2', '', '', '', 0, "'2026-12-27", "'12:00", "'13:00", 60, '']);
    evSheet.appendRow(['cal_C', 'c1', 'Keep C1', '', '', '', 0, "'2026-12-26", "'14:00", "'15:00", 60, '']);

    const info = ExternalCalendarRepository.ExtCalRepo_replaceEventsBatch(ss, 'cal_B', [
      { uid: 'b_new', summary: 'New B1', description: '', start_utc: '', end_utc: '', all_day: 0, date_key: '2026-12-28', start_time: '15:00', end_time: '16:00', duration_minutes: 60 }
    ], '2026-12-26T10:00:00Z');

    expect(info.rowsWritten).toBe(1);
    expect(info.otherRowsTouched).toBe(0);
    const rows = evSheet.getDataRange().getValues().slice(1);
    expect(rows.map((r: any[]) => `${r[0]}:${r[2]}`)).toEqual(['cal_A:Keep A1', 'cal_B:New B1', 'cal_C:Keep C1']);
  });

  it('Item 4: migrates payment_void_* Script Properties to IdempotencyMarkers and prevents double void', () => {
    const store = (globalThis as any).__mockPropertiesStore;
    store['payment_void_old_1'] = JSON.stringify({ status: 'VOID', void_reason: 'dup', voided_at: '2026-11-29T00:00:00Z' });
    store['KEEP_CONFIG'] = 'ok';

    const mig = PaymentService.migratePaymentVoidMarkersToSheet(ss);
    expect(mig.success).toBe(true);
    expect(mig.data.migratedCount).toBe(1);
    expect(mig.data.verifiedCount).toBe(1);
    expect(mig.data.deletedPropertiesCount).toBe(1);
    expect(mig.data.remainingPropertyKeys).toEqual(['KEEP_CONFIG']);

    // Idempotent void retry finds marker in IdempotencyMarkers tab even with empty Script Properties
    const retry = PaymentService.Payments_void(ss, { payment_id: 'old_1', void_reason: 'dup' }, { role: 'admin' });
    expect(retry.success).toBe(true);
    expect(retry.meta?.idempotentRetry).toBe(true);
    expect(retry.data.status).toBe('VOID');
  });
});
