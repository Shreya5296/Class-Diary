import { describe, it, expect, beforeEach } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/mockSpreadsheet';

const require = createRequire(import.meta.url);
const RenewalIdempotency = require('../../02-backend/apps-script/packages/RenewalIdempotency.gs');
const PendingMakeupStore = require('../../02-backend/apps-script/classes/PendingMakeupStore.gs');
const ClassEntitlementService = require('../../02-backend/apps-script/classes/ClassEntitlementService.gs');
const StudentStatusSync = require('../../02-backend/apps-script/students/StudentStatusSync.gs');
const IdempotencyRetention = require('../../02-backend/apps-script/packages/IdempotencyRetention.gs');
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');

describe('Seven-item hardening verification', () => {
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

  it('Item 3: migrates renewal_idemp_* into single IdempotencyMarkers tab and deletes properties', () => {
    const store = (globalThis as any).__mockPropertiesStore;
    store['renewal_idemp_r1'] = JSON.stringify({ student_id: 'STU_1', outcome: 'SUCCESS', new_classes: 10 });
    store['extcal_idemp_e1'] = JSON.stringify({ ok: true });
    store['KEEP_ME'] = '1';

    const res = RenewalIdempotency.migrateRenewalMarkersToSheet(ss);
    expect(res.success).toBe(true);
    expect(res.data.sheetName).toBe('IdempotencyMarkers');
    expect(res.data.migratedRenewalCount).toBe(1);
    expect(res.data.verifiedCount).toBe(1);
    expect(res.data.deletedExtCalCount).toBe(1);
    expect(res.data.remainingPropertyKeys).toEqual(['KEEP_ME']);

    const sheet = ss.getSheetByName('IdempotencyMarkers');
    expect(sheet.getLastRow()).toBe(2);
    expect(sheet.getRange(1, 1, 1, 5).getValues()[0]).toEqual([
      'marker_key', 'scope', 'status', 'payload_json', 'updated_at'
    ]);
  });

  it('Item 4: migrates pending_makeups_v1 to PendingMakeups tab and surfaces write failures', () => {
    const store = (globalThis as any).__mockPropertiesStore;
    store['pending_makeups_v1'] = JSON.stringify({
      STU_007: [{ source_session_id: 's1', package_id: 'p1', created_at: '2026-12-20T10:00:00Z' }],
      STU_008: [{ source_session_id: 's2', package_id: 'p2', created_at: '2026-12-21T10:00:00Z' }]
    });

    const mig = PendingMakeupStore.migratePendingMakeupsToSheet(ss);
    expect(mig.success).toBe(true);
    expect(mig.data.beforeCount).toBe(2);
    expect(mig.data.afterCount).toBe(2);
    expect(mig.data.deletedProperty).toBe(true);
    expect(store['pending_makeups_v1']).toBeUndefined();

    const pmSheet = ss.getSheetByName('PendingMakeups');
    expect(pmSheet.getRange(1, 1, 1, 4).getValues()[0]).toEqual([
      'student_id', 'source_session_id', 'package_id', 'created_at'
    ]);
    expect(PendingMakeupStore.PendingMakeups_getCount('STU_007', ss)).toBe(1);

    // Simulate sheet write failure -> MUST surface failed: true instead of ignoring
    const origGetRange = pmSheet.getRange;
    pmSheet.getRange = () => { throw new Error('Simulated sheet write quota error'); };
    const failAdd = PendingMakeupStore.PendingMakeups_add('STU_007', { source_session_id: 's3' }, ss);
    pmSheet.getRange = origGetRange;
    expect(failAdd.added).toBe(false);
    expect(failAdd.failed).toBe(true);
    expect(String(failAdd.error)).toContain('Simulated sheet write quota error');
  });

  it('Item 5: single backend credit rule computes student counts identically', () => {
    const stuSheet = ss.insertSheet('Students');
    stuSheet.appendRow(['student_id', 'student_name', 'status']);
    stuSheet.appendRow(['STU_1', 'Seerat', 'ACTIVE']);
    const pkgSheet = ss.insertSheet('Packages');
    pkgSheet.appendRow(['student_id', 'student_name', 'plan_type', 'currency', 'package_price', 'per_class', 'classes_purchased', 'start_date', 'end_date', 'next_due_date', 'class_duration', 'class_schedule']);
    pkgSheet.appendRow(['STU_1', 'Seerat', 'Fixed', 'INR', 10000, 1000, 10, '2026-12-01', '2027-02-01', '', 60, '']);
    const clsSheet = ss.insertSheet('ClassSessions');
    clsSheet.appendRow(['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes']);
    clsSheet.appendRow(['STU_1', 'Seerat', '2026-12-10', '10:00', 'PRESENT', 'COMPLETED', true, '', '']);
    clsSheet.appendRow(['STU_1', 'Seerat', '2026-12-12', '10:00', 'ABSENT', 'COMPLETED', false, '', 'sick']);
    clsSheet.appendRow(['STU_1', 'Seerat', '2026-12-26', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']);

    const sessions = [
      { student_id: 'STU_1', attendance_status: 'PRESENT', session_status: 'COMPLETED', deduct_class: true },
      { student_id: 'STU_1', attendance_status: 'ABSENT', session_status: 'COMPLETED', deduct_class: false },
      { student_id: 'STU_1', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false }
    ];
    expect(ClassEntitlementService.isClassSessionDeductible(sessions[0])).toBe(true);
    expect(ClassEntitlementService.isClassSessionDeductible(sessions[1])).toBe(false);
    expect(ClassEntitlementService.isClassSessionDeductible(sessions[2])).toBe(false);

    const derived = StudentStatusSync.applyDerivedStatusToStudents(ss, [{ student_id: 'STU_1', student_name: 'Seerat', status: 'ACTIVE' }]);
    expect(derived[0].total_purchased_classes).toBe(10);
    expect(derived[0].consumed_classes).toBe(1);
    expect(derived[0].remaining_classes).toBe(9);
  });

  it('Item 6: page.classes filters by from/to window while keeping total_classes_count and student credit counts', () => {
    const stuSheet = ss.insertSheet('Students');
    stuSheet.appendRow(['student_id', 'student_name', 'status']);
    stuSheet.appendRow(['STU_1', 'Seerat', 'ACTIVE']);
    const pkgSheet = ss.insertSheet('Packages');
    pkgSheet.appendRow(['student_id', 'student_name', 'plan_type', 'currency', 'package_price', 'per_class', 'classes_purchased', 'start_date', 'end_date', 'next_due_date', 'class_duration', 'class_schedule']);
    pkgSheet.appendRow(['STU_1', 'Seerat', 'Fixed', 'INR', 10000, 1000, 10, '2026-01-01', '2027-05-01', '', 60, '']);
    const clsSheet = ss.insertSheet('ClassSessions');
    clsSheet.appendRow(['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes']);
    clsSheet.appendRow(['STU_1', 'Seerat', '2026-02-01', '10:00', 'PRESENT', 'COMPLETED', true, '', 'old']);
    clsSheet.appendRow(['STU_1', 'Seerat', '2026-12-20', '10:00', 'PRESENT', 'COMPLETED', true, '', 'recent']);

    const windowed = ReportService.Reports_getPageClasses(ss, { from: '2026-12-01', to: '2026-12-31' }).data;
    expect(windowed.classes.length).toBe(1);
    expect(windowed.classes[0].schedule_date).toBe('2026-12-20');
    expect(windowed.classes[0].counts_toward_package).toBe(true);
    expect(windowed.total_classes_count).toBe(2);
    expect(windowed.students[0].consumed_classes).toBe(2);
    expect(windowed.students[0].remaining_classes).toBe(8);
  });

  it('Item 7: flags Script Properties usage above 70%', () => {
    const store = (globalThis as any).__mockPropertiesStore;
    for (let i = 0; i < 360; i++) store['k_' + i] = 'v';
    const usage = IdempotencyRetention.getScriptPropertiesUsage();
    expect(usage.overWarningThreshold).toBe(true);
    expect(usage.keyCount).toBe(360);
  });
});
