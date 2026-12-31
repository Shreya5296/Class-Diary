import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');

function createMockSheet(name: string, initialRows: any[][], initialBgs: string[][]) {
  const rows = initialRows.map((r) => r.slice());
  const bgs = initialBgs.map((b) => b.slice());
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
      getValues: () => rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc)),
      setValues: (vals: any[][]) => {
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nc; j++) {
            rows[r - 1 + i][c - 1 + j] = vals[i][j];
          }
        }
      },
      setBackgrounds: (colors: string[][]) => {
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nc; j++) {
            bgs[r - 1 + i][c - 1 + j] = colors[i][j];
          }
        }
      },
      setNumberFormat: () => {},
    }),
    _rows: rows,
    _bgs: bgs,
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
});
