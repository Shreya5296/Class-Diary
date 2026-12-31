import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const SheetCache = require('../../02-backend/apps-script/sheets/SheetCache.gs');
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');

function createMockSheet(name: string, initialRows: any[][], initialBgs: string[][]) {
  const rows = initialRows.map((r) => r.slice());
  const bgs = initialBgs.map((b) => b.slice());
  const getRangeCalls: Array<{ r: number; c: number; nr: number; nc: number; op: string }> = [];
  const sheet: any = {
    getName: () => name,
    getLastRow: () => rows.length,
    getLastColumn: () => rows[0]?.length || 0,
    getMaxColumns: () => Math.max(rows[0]?.length || 0, 12),
    insertColumnAfter: () => {},
    insertRowsBefore: (rowIdx: number, numRows: number) => {
      const colCount = rows[0].length;
      const blankRows = Array.from({ length: numRows }, () => Array(colCount).fill(''));
      const blankBgs = Array.from({ length: numRows }, () => Array(colCount).fill('#ffffff'));
      rows.splice(rowIdx - 1, 0, ...blankRows);
      bgs.splice(rowIdx - 1, 0, ...blankBgs);
    },
    getRange: (r: number, c: number, nr = 1, nc = 1) => ({
      getValues: () => {
        getRangeCalls.push({ r, c, nr, nc, op: 'getValues' });
        return rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc));
      },
      setValues: (vals: any[][]) => {
        getRangeCalls.push({ r, c, nr, nc, op: 'setValues' });
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nc; j++) {
            rows[r - 1 + i][c - 1 + j] = vals[i][j];
          }
        }
      },
      setBackgrounds: (colors: string[][]) => {
        getRangeCalls.push({ r, c, nr, nc, op: 'setBackgrounds' });
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nc; j++) {
            bgs[r - 1 + i][c - 1 + j] = colors[i][j];
          }
        }
      },
      setBackground: (color: string) => {
        getRangeCalls.push({ r, c, nr, nc, op: 'setBackground' });
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nc; j++) {
            bgs[r - 1 + i][c - 1 + j] = color;
          }
        }
      },
      setNumberFormat: () => {
        getRangeCalls.push({ r, c, nr, nc, op: 'setNumberFormat' });
      },
    }),
    _rows: rows,
    _bgs: bgs,
    _getRangeCalls: getRangeCalls,
  };
  return sheet;
}

describe('ClassSessions single-block batch insert', () => {
  it('inserts an interleaved 6-row batch across 3 students in one block with exact order, DD/MM/YYYY + 12h text, and row backgrounds', () => {
    const headers = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    const makeRow = (sid: string, name: string, dmy: string, t12: string, att: string, sess: string, reason = '', deduct = false) =>
      headers.map((h: string) => {
        if (h === 'student_id') return sid;
        if (h === 'student_name') return name;
        if (h === 'schedule_date') return dmy;
        if (h === 'schedule_time') return t12;
        if (h === 'attendance_status') return att;
        if (h === 'session_status') return sess;
        if (h === 'cancellation_reason') return reason;
        if (h === 'deduct_class') return deduct;
        if (h === 'duration_minutes') return 60;
        return '';
      });

    // Existing 3 rows (for Alice & Bob) in sorted order, with distinct colours
    const initialRows = [
      headers.slice(),
      makeRow('STU_1', 'Alice', '02/12/2026', '10:00 AM', 'Attended', 'COMPLETED', '', true),
      makeRow('STU_2', 'Bob', '05/12/2026', '2:00 PM', 'Not Attended', 'CANCELLED', 'Sick', false),
      makeRow('STU_1', 'Alice', '10/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED', '', false),
    ];
    const colCount = headers.length;
    const initialBgs = [
      Array(colCount).fill('#ffffff'),
      Array(colCount).fill('#dcfce7'), // Attended -> green
      Array(colCount).fill('#fee2e2'), // Not Attended (non-absent) -> red
      Array(colCount).fill('#ffffff'), // Scheduled -> white
    ];

    const sheet = createMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, initialRows, initialBgs);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    const preloadedAll = [
      { _rowIndex: 2, student_id: 'STU_1', student_name: 'Alice', schedule_date: '2026-12-02', schedule_time: '10:00', attendance_status: 'Attended', session_status: 'COMPLETED', cancellation_reason: '', deduct_class: true, duration_minutes: 60 },
      { _rowIndex: 3, student_id: 'STU_2', student_name: 'Bob', schedule_date: '2026-12-05', schedule_time: '14:00', attendance_status: 'Not Attended', session_status: 'CANCELLED', cancellation_reason: 'Sick', deduct_class: false, duration_minutes: 60 },
      { _rowIndex: 4, student_id: 'STU_1', student_name: 'Alice', schedule_date: '2026-12-10', schedule_time: '10:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', cancellation_reason: '', deduct_class: false, duration_minutes: 60 },
    ];

    // Interleaved 6-row batch for Charlie, Alice, Bob
    const batch = [
      { student_id: 'STU_3', student_name: 'Charlie', schedule_date: '2026-12-01', schedule_time: '09:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
      { student_id: 'STU_3', student_name: 'Charlie', schedule_date: '2026-12-05', schedule_time: '14:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
      { student_id: 'STU_2', student_name: 'Bob', schedule_date: '2026-12-03', schedule_time: '16:30', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
      { student_id: 'STU_3', student_name: 'Charlie', schedule_date: '2026-12-12', schedule_time: '11:15', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
      { student_id: 'STU_1', student_name: 'Alice', schedule_date: '2026-12-05', schedule_time: '14:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
      { student_id: 'STU_2', student_name: 'Bob', schedule_date: '2026-12-08', schedule_time: '18:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
    ];

    ClassRepository.Classes_insertMany(ss, batch, preloadedAll);

    const stuIdx = headers.indexOf('student_name');
    const dateIdx = headers.indexOf('schedule_date');
    const timeIdx = headers.indexOf('schedule_time');
    const dataRows = sheet._rows.slice(1);
    const dataBgs = sheet._bgs.slice(1).map((b: string[]) => b[0]);

    expect(dataRows).toHaveLength(9);
    expect(dataRows.map((r: any[]) => [r[dateIdx], r[timeIdx], r[stuIdx]])).toEqual([
      ['01/12/2026', '9:00 AM', 'Charlie'],
      ['02/12/2026', '10:00 AM', 'Alice'],
      ['03/12/2026', '4:30 PM', 'Bob'],
      ['05/12/2026', '2:00 PM', 'Alice'],
      ['05/12/2026', '2:00 PM', 'Bob'],
      ['05/12/2026', '2:00 PM', 'Charlie'],
      ['08/12/2026', '6:00 PM', 'Bob'],
      ['10/12/2026', '10:00 AM', 'Alice'],
      ['12/12/2026', '11:15 AM', 'Charlie'],
    ]);

    expect(dataBgs).toEqual([
      '#ffffff', // Charlie 01/12
      '#dcfce7', // Alice 02/12 Attended
      '#ffffff', // Bob 03/12
      '#ffffff', // Alice 05/12
      '#fee2e2', // Bob 05/12 Not Attended
      '#ffffff', // Charlie 05/12
      '#ffffff', // Bob 08/12
      '#ffffff', // Alice 10/12
      '#ffffff', // Charlie 12/12
    ]);
    expect(sheet._lastInsertedStartRow).toBe(2);
    expect(sheet._lastInsertedCount).toBe(6);
    expect(sheet._lastInsertedColored).toBe(true);
  });

  it('merged insert leaves every row after spanEnd untouched and in order, and performs no full-width read of the whole tab', () => {
    const headers = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    const makeRow = (sid: string, name: string, dmy: string, t12: string, att: string, sess: string, notes = '') =>
      headers.map((h: string) => {
        if (h === 'student_id') return sid;
        if (h === 'student_name') return name;
        if (h === 'schedule_date') return dmy;
        if (h === 'schedule_time') return t12;
        if (h === 'attendance_status') return att;
        if (h === 'session_status') return sess;
        if (h === 'session_notes') return notes;
        if (h === 'duration_minutes') return 60;
        return '';
      });

    const initialRows = [
      headers.slice(),
      makeRow('STU_1', 'Alice', '01/12/2026', '10:00 AM', 'Attended', 'COMPLETED', 'n1'),
      makeRow('STU_2', 'Bob', '05/12/2026', '2:00 PM', 'Attended', 'COMPLETED', 'n2'),
      makeRow('STU_1', 'Alice', '20/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED', 'tail-1'),
      makeRow('STU_2', 'Bob', '25/12/2026', '4:00 PM', 'NOT_MARKED', 'SCHEDULED', 'tail-2'),
    ];
    const colCount = headers.length;
    const initialBgs = [
      Array(colCount).fill('#ffffff'),
      Array(colCount).fill('#dcfce7'),
      Array(colCount).fill('#dcfce7'),
      Array(colCount).fill('#ffffff'),
      Array(colCount).fill('#ffffff'),
    ];
    const sheet = createMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, initialRows, initialBgs);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    // Pass empty preloadedAll to force key-column scan + bounded [firstRow..spanEnd] window read
    const batch = [
      { student_id: 'STU_3', student_name: 'Charlie', schedule_date: '2026-12-03', schedule_time: '11:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
      { student_id: 'STU_3', student_name: 'Charlie', schedule_date: '2026-12-10', schedule_time: '11:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', deduct_class: false, duration_minutes: 60 },
    ];
    ClassRepository.Classes_insertMany(ss, batch, []);

    const fullTabReads = sheet._getRangeCalls.filter((c: any) => c.op === 'getValues' && c.nr >= 4 && c.nc === colCount);
    expect(fullTabReads).toHaveLength(0);
    // Tail rows (20/12 and 25/12) were never written to by setValues or setBackgrounds
    const writeCalls = sheet._getRangeCalls.filter((c: any) => c.op === 'setValues' || c.op === 'setBackgrounds');
    for (const wc of writeCalls) {
      expect(wc.r + wc.nr - 1).toBeLessThanOrEqual(5); // window is rows 3..5 only; rows 6..7 untouched
    }
    const notesIdx = headers.indexOf('session_notes');
    expect(sheet._rows[5][notesIdx]).toBe('tail-1');
    expect(sheet._rows[6][notesIdx]).toBe('tail-2');
  });

  it('SheetCache_flushExecScope skips flush when not dirty and flushes after SheetCache_setExecRows', () => {
    const store: Record<string, string> = {};
    let putCount = 0;
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (k: string) => store[k] || null,
        put: (k: string, v: string) => { store[k] = v; putCount++; },
        remove: (k: string) => { delete store[k]; },
      }),
    };
    try {
      SheetCache.SheetCache_resetScope();
      const scope = (globalThis as any).__sheetExecScope;
      scope.rows['ClassSessions'] = [['student_id'], ['STU_1']];
      SheetCache.SheetCache_flushExecScope(['ClassSessions']);
      expect(putCount).toBe(0);

      SheetCache.SheetCache_setExecRows('ClassSessions', [['student_id'], ['STU_1'], ['STU_2']]);
      expect(scope.dirty['ClassSessions']).toBe(true);
      SheetCache.SheetCache_flushExecScope(['ClassSessions']);
      expect(putCount).toBeGreaterThan(0);
      expect(scope.dirty['ClassSessions']).toBeUndefined();
    } finally {
      delete (globalThis as any).CacheService;
      SheetCache.SheetCache_resetScope();
    }
  });

  it('Classes_batchSchedule preserves existing Attended/Not Attended row colours inside a merged window', () => {
    const headers = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
    const makeRow = (sid: string, name: string, dmy: string, t12: string, att: string, sess: string) =>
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
    const initialRows = [
      headers.slice(),
      makeRow('STU_1', 'Alice', '02/12/2026', '10:00 AM', 'Attended', 'COMPLETED'),
      makeRow('STU_2', 'Bob', '06/12/2026', '2:00 PM', 'Not Attended', 'CANCELLED'),
      makeRow('STU_1', 'Alice', '20/12/2026', '10:00 AM', 'NOT_MARKED', 'SCHEDULED'),
    ];
    const colCount = headers.length;
    const initialBgs = [
      Array(colCount).fill('#ffffff'),
      Array(colCount).fill('#dcfce7'),
      Array(colCount).fill('#fee2e2'),
      Array(colCount).fill('#ffffff'),
    ];
    const sheet = createMockSheet(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS, initialRows, initialBgs);
    const stuHeaders = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.STUDENTS);
    const stuSheet = createMockSheet(SheetRegistry.SHEET_NAMES.STUDENTS, [stuHeaders, stuHeaders.map((h: string) => (h === 'student_id' ? 'STU_3' : h === 'student_name' ? 'Charlie' : h === 'status' ? 'ACTIVE' : ''))], [Array(stuHeaders.length).fill('#ffffff'), Array(stuHeaders.length).fill('#ffffff')]);
    const pkgHeaders = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.PACKAGES);
    const pkgSheet = createMockSheet(SheetRegistry.SHEET_NAMES.PACKAGES, [pkgHeaders], [Array(pkgHeaders.length).fill('#ffffff')]);
    const ss = {
      getSheetByName: (n: string) => (
        n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet
          : n === SheetRegistry.SHEET_NAMES.STUDENTS ? stuSheet
            : n === SheetRegistry.SHEET_NAMES.PACKAGES ? pkgSheet
              : null
      ),
    };
    const preloaded = [
      { _rowIndex: 2, student_id: 'STU_1', student_name: 'Alice', schedule_date: '2026-12-02', schedule_time: '10:00', attendance_status: 'Attended', session_status: 'COMPLETED', duration_minutes: 60 },
      { _rowIndex: 3, student_id: 'STU_2', student_name: 'Bob', schedule_date: '2026-12-06', schedule_time: '14:00', attendance_status: 'Not Attended', session_status: 'CANCELLED', duration_minutes: 60 },
      { _rowIndex: 4, student_id: 'STU_1', student_name: 'Alice', schedule_date: '2026-12-20', schedule_time: '10:00', attendance_status: 'NOT_MARKED', session_status: 'SCHEDULED', duration_minutes: 60 },
    ];
    ClassService.Classes_batchSchedule(ss, {
      student_id: 'STU_3',
      student_name: 'Charlie',
      _preloadedStudent: { student_id: 'STU_3', student_name: 'Charlie', status: 'ACTIVE' },
      _preloadedPackages: [{ package_id: 'PKG_3', student_id: 'STU_3', status: 'ACTIVE', classes_purchased: 5, class_duration: 60 }],
      _preloadedSessions: preloaded,
      _skipEndSync: true,
      sessions: [
        { schedule_date: '2026-12-01', schedule_time: '09:00', duration_minutes: 60 },
        { schedule_date: '2026-12-10', schedule_time: '09:00', duration_minutes: 60 },
      ],
    }, { actorId: 'admin' });

    const dataBgs = sheet._bgs.slice(1).map((b: string[]) => b[0]);
    expect(dataBgs).toEqual([
      '#ffffff', // Charlie 01/12
      '#dcfce7', // Alice 02/12 Attended preserved!
      '#fee2e2', // Bob 06/12 Not Attended preserved!
      '#ffffff', // Charlie 10/12
      '#ffffff', // Alice 20/12
    ]);
  });
});
