import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'module';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const PaymentService = require('../../02-backend/apps-script/payments/PaymentService.gs');
const SheetRowColorService = require('../../02-backend/apps-script/sheets/SheetRowColorService.gs');
const SheetCache = require('../../02-backend/apps-script/sheets/SheetCache.gs');
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');

function createNarrowMockSheet(name: string, initialRows: any[][]) {
  const rows = initialRows.map((r) => r.slice());
  const bgs = initialRows.map((r) => r.map(() => '#ffffff'));
  const rangeCalls: Array<{ r: number; c: number; nr: number; nc: number; op?: string }> = [];
  const sheet: any = {
    getName: () => name,
    getLastRow: () => rows.length,
    getLastColumn: () => rows[0]?.length || 0,
    getMaxColumns: () => Math.max(rows[0]?.length || 0, 12),
    insertColumnAfter: () => {},
    insertRowBefore: (rowIdx: number) => {
      const colCount = rows[0].length;
      rows.splice(rowIdx - 1, 0, Array(colCount).fill(''));
      bgs.splice(rowIdx - 1, 0, Array(colCount).fill('#ffffff'));
    },
    getDataRange: () => ({
      getValues: () => rows.map((r) => r.slice()),
    }),
    getRange: (r: number, c: number, nr = 1, nc = 1) => {
      rangeCalls.push({ r, c, nr, nc });
      return {
        getValues: () => rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc)),
        setValues: (vals: any[][]) => {
          for (let i = 0; i < nr; i++) {
            for (let j = 0; j < nc; j++) rows[r - 1 + i][c - 1 + j] = vals[i][j];
          }
        },
        setBackground: (color: string) => {
          rangeCalls.push({ r, c, nr, nc, op: 'setBackground' });
          for (let i = 0; i < nr; i++) {
            for (let j = 0; j < nc; j++) bgs[r - 1 + i][c - 1 + j] = color;
          }
        },
        setNumberFormat: () => {},
      };
    },
    _rows: rows,
    _bgs: bgs,
    _rangeCalls: rangeCalls,
  };
  return sheet;
}

describe('ClassRepository.Classes_findByIdNarrow & review fixes', () => {
  const headers = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
  const makeRow = (sid: string, name: string, dmy: string, t12: string, att = 'NOT_MARKED', sess = 'SCHEDULED') =>
    headers.map((h: string) => {
      if (h === 'student_id') return sid;
      if (h === 'student_name') return name;
      if (h === 'schedule_date') return dmy;
      if (h === 'schedule_time') return t12;
      if (h === 'attendance_status') return att;
      if (h === 'session_status') return sess;
      if (h === 'duration_minutes') return 60;
      return '';
    });

  it('resolves a normal 3-part session id via date window without reading all rows', () => {
    const sheet = createNarrowMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, [
      headers.slice(),
      makeRow('STU_1', 'Alice', '01/12/2026', '10:00 AM'),
      makeRow('STU_2', 'Bob', '05/12/2026', '2:00 PM'),
      makeRow('STU_1', 'Alice', '10/12/2026', '10:00 AM'),
    ]);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    const hits = ClassRepository.Classes_findByIdNarrow(ss, 'STU_2__2026-12-05__14:00');
    expect(hits).toHaveLength(1);
    expect(hits[0].student_id).toBe('STU_2');
    expect(hits[0]._rowIndex).toBe(3);
    const fullReads = sheet._rangeCalls.filter((c: any) => !c.op && c.nr === 3 && c.nc === headers.length);
    expect(fullReads).toHaveLength(0);
  });

  it('returns null when session id does not parse into 3 parts', () => {
    const sheet = createNarrowMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, [
      headers.slice(),
      makeRow('STU_1', 'Alice', '01/12/2026', '10:00 AM'),
    ]);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    expect(ClassRepository.Classes_findByIdNarrow(ss, 'cls_legacy_id')).toBeNull();
    expect(ClassRepository.Classes_findByIdNarrow(ss, 'STU_1__bad-date__10:00')).toBeNull();
  });

  it('returns null when date window has no matching rows', () => {
    const sheet = createNarrowMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, [
      headers.slice(),
      makeRow('STU_1', 'Alice', '01/12/2026', '10:00 AM'),
      makeRow('STU_1', 'Alice', '10/12/2026', '10:00 AM'),
    ]);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    expect(ClassRepository.Classes_findByIdNarrow(ss, 'STU_1__2026-12-05__10:00')).toBeNull();
  });

  it('returns null when two live rows match the same id so Classes_complete falls back and returns AMBIGUOUS_SESSION', () => {
    const sheet = createNarrowMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, [
      headers.slice(),
      makeRow('STU_1', 'Alice', '05/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED'),
      makeRow('STU_1', 'Alice', '05/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED'),
    ]);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    expect(ClassRepository.Classes_findByIdNarrow(ss, 'STU_1__2026-12-05__10:00')).toBeNull();

    const res = ClassService.Classes_complete(ss, {
      session_id: 'STU_1__2026-12-05__10:00',
      attendance_status: 'Attended',
      current_time: '2026-12-06T12:00:00+05:30',
    }, { actorId: 'admin' });
    expect(res.success).toBe(false);
    expect(res.code).toBe('AMBIGUOUS_SESSION');
  });

  it('FIX A: Classes_insert catches an out-of-date-order duplicate row and does not insert a second row', () => {
    const sheet = createNarrowMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, [
      headers.slice(),
      makeRow('STU_1', 'Alice', '10/12/2026', '10:00 AM'), // out of date order!
      makeRow('STU_2', 'Bob', '01/12/2026', '10:00 AM'),
      makeRow('STU_2', 'Bob', '15/12/2026', '10:00 AM'),
    ]);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    const res = ClassRepository.Classes_insert(ss, {
      student_id: 'STU_1',
      student_name: 'Alice',
      schedule_date: '2026-12-10',
      schedule_time: '10:00',
    });
    expect(res.student_id).toBe('STU_1');
    expect(sheet._rows).toHaveLength(4); // header + 3 rows, no duplicate added
  });

  it('FIX B: Payments_record idempotent retry returns the real in_inr value', () => {
    const ss = new MockSpreadsheet();
    const stuHdr = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.STUDENTS);
    const stuSheet = ss.insertSheet('Students');
    stuSheet.rows.push(stuHdr, stuHdr.map((h: string) => (h === 'student_id' ? 'STU_GBP' : h === 'student_name' ? 'Gbp Kid' : h === 'status' ? 'ACTIVE' : '')));
    ss.insertSheet('Payments').rows.push(SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.PAYMENTS));
    ss.insertSheet('Packages').rows.push(SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.PACKAGES));

    const first = PaymentService.Payments_record(ss, {
      student_id: 'STU_GBP',
      student_name: 'Gbp Kid',
      payment_date: '2026-12-15',
      amount: 150,
      currency: 'GBP',
      in_inr: 19000,
      idempotency_key: 'idem_gbp_150',
    }, { actorId: 'admin' });
    expect(first.success).toBe(true);
    expect(first.data.in_inr).toBe(19000);

    const retry = PaymentService.Payments_record(ss, {
      student_id: 'STU_GBP',
      student_name: 'Gbp Kid',
      payment_date: '2026-12-15',
      amount: 150,
      currency: 'GBP',
      in_inr: 19000,
      idempotency_key: 'idem_gbp_150',
    }, { actorId: 'admin' });
    expect(retry.success).toBe(true);
    expect(retry.data.in_inr).toBe(19000);
    expect(retry.meta?.idempotentRetry).toBe(true);
  });

  it('FIX C: Classes_complete (Attended) performs only 1 full ClassSessions read (no extra read in status sync)', () => {
    const ss = new MockSpreadsheet();
    const stuHdr = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.STUDENTS);
    const stuSheet = ss.insertSheet('Students');
    stuSheet.rows.push(stuHdr, stuHdr.map((h: string) => (h === 'student_id' ? 'STU_ATT' : h === 'student_name' ? 'Att Kid' : h === 'status' ? 'ACTIVE' : '')));
    const pkgHdr = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.PACKAGES);
    const pkgSheet = ss.insertSheet('Packages');
    pkgSheet.rows.push(pkgHdr, pkgHdr.map((h: string) => (h === 'package_id' ? 'PKG_ATT' : h === 'student_id' ? 'STU_ATT' : h === 'classes_purchased' ? 4 : h === 'status' ? 'ACTIVE' : '')));
    const csSheet = ss.insertSheet('ClassSessions');
    csSheet.rows.push(headers.slice(), makeRow('STU_ATT', 'Att Kid', '05/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED'));

    const getDataSpy = vi.spyOn(csSheet, 'getData');
    const res = ClassService.Classes_complete(ss, {
      session_id: 'STU_ATT__2026-12-05__10:00',
      attendance_status: 'Attended',
      current_time: '2026-12-06T12:00:00+05:30',
    }, { actorId: 'admin' });
    expect(res.success).toBe(true);
    expect(getDataSpy).toHaveBeenCalledTimes(1);
  });

  it('FIX D: after manual sheet edit with stale _cachedLastRow/meta, Classes_insert sorts accurately and recolor spans full width', () => {
    SheetCache.SheetCache_resetScope();
    const sheet = createNarrowMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, [
      headers.slice(),
      makeRow('STU_1', 'Alice', '01/12/2026', '10:00 AM', 'Attended', 'COMPLETED'),
      makeRow('STU_2', 'Bob', '15/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED'),
    ]);
    // Simulate stale meta & _cachedLastRow = 2 before a manual row was added (now 3 rows)
    sheet._cachedLastRow = 2;
    SheetCache.SheetCache_setMeta(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, { lastRow: 2, headerRow: headers.slice(0, 4) });
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    ClassRepository.Classes_insert(ss, {
      student_id: 'STU_3',
      student_name: 'Charlie',
      schedule_date: '2026-12-10',
      schedule_time: '11:00',
      attendance_status: 'NOT_MARKED',
      session_status: 'SCHEDULED',
    });

    const dateIdx = headers.indexOf('schedule_date');
    expect(sheet._rows.slice(1).map((r: any[]) => r[dateIdx])).toEqual([
      '01/12/2026',
      '10/12/2026',
      '15/12/2026',
    ]);

    // Recolor row 2 with stale _cachedLastRow=2 and short _cachedHeaderRow -> must still span full headers.length
    sheet._cachedLastRow = 2;
    sheet._cachedHeaderRow = headers.slice(0, 4);
    SheetRowColorService.recolorClassSessionsRow(sheet, 2);
    const bgCalls = sheet._rangeCalls.filter((c: any) => c.op === 'setBackground' && c.r === 2);
    expect(bgCalls[bgCalls.length - 1].nc).toBe(headers.length);
  });
});
