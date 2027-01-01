import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');

function createNarrowMockSheet(name: string, initialRows: any[][]) {
  const rows = initialRows.map((r) => r.slice());
  const rangeCalls: Array<{ r: number; c: number; nr: number; nc: number }> = [];
  const sheet: any = {
    getName: () => name,
    getLastRow: () => rows.length,
    getLastColumn: () => rows[0]?.length || 0,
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
        setBackground: () => {},
        setNumberFormat: () => {},
      };
    },
    _rows: rows,
    _rangeCalls: rangeCalls,
  };
  return sheet;
}

describe('ClassRepository.Classes_findByIdNarrow', () => {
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
    // Only header (1 row), single date column (3x1), and 1 matched window row (1xN) were read
    const fullReads = sheet._rangeCalls.filter((c: any) => c.nr === 3 && c.nc === headers.length);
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
});
