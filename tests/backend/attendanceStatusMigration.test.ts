import { describe, expect, it } from 'vitest';

const SheetRegistry = require('../../02-backend/apps-script/sheets/SheetRegistry.gs');
const { migrateClassSessionsAttendanceStatus } = require('../../02-backend/apps-script/classes/AttendanceStatusMigration.gs');

function createMigrationMockSheet(initialRows: any[][], initialBgs: string[][]) {
  const rows = initialRows.map((r) => r.slice());
  const bgs = initialBgs.map((r) => r.slice());
  return {
    rows,
    bgs,
    getName: () => SheetRegistry.SHEET_NAMES.CLASS_SESSIONS,
    getLastRow: () => rows.length,
    getLastColumn: () => rows[0].length,
    getRange: (r: number, c: number, nr: number, nc: number) => ({
      getValues: () => rows.slice(r - 1, r - 1 + nr).map((row) => row.slice(c - 1, c - 1 + nc)),
      setValues: (vals: any[][]) => {
        for (let i = 0; i < nr; i++) {
          for (let j = 0; j < nc; j++) {
            rows[r - 1 + i][c - 1 + j] = vals[i][j];
          }
        }
      },
    }),
  };
}

describe('AttendanceStatusMigration.migrateClassSessionsAttendanceStatus', () => {
  const headers = SheetRegistry.getExpectedHeaders(SheetRegistry.SHEET_NAMES.CLASS_SESSIONS);
  const attIdx = headers.indexOf('attendance_status');
  const makeRow = (sid: string, att: string) =>
    headers.map((h: string) => (h === 'student_id' ? sid : h === 'attendance_status' ? att : 'val'));

  it('reports dry-run counts without mutating, then migrates legacy statuses preserving all other cells and colours', () => {
    const initialRows = [
      headers.slice(),
      makeRow('S1', 'PRESENT'),
      makeRow('S2', 'ABSENT'),
      makeRow('S3', 'NOT_MARKED'),
      makeRow('S4', 'Attended'),
      makeRow('S5', 'Not Attended'),
      makeRow('S6', 'Not Marked'),
    ];
    const initialBgs = initialRows.map((_, i) => headers.map(() => (i === 1 ? '#d1fae5' : i === 2 ? '#fee2e2' : '#ffffff')));
    const sheet = createMigrationMockSheet(initialRows, initialBgs);
    const ss = { getSheetByName: (n: string) => (n === SheetRegistry.SHEET_NAMES.CLASS_SESSIONS ? sheet : null) };

    const dry = migrateClassSessionsAttendanceStatus(true, ss);
    expect(dry.dryRun).toBe(true);
    expect(dry.wouldChange).toBe(3);
    expect(dry.changed).toBe(0);
    expect(dry.beforeCounts).toEqual({
      PRESENT: 1,
      ABSENT: 1,
      NOT_MARKED: 1,
      Attended: 1,
      'Not Attended': 1,
      'Not Marked': 1,
    });
    expect(sheet.rows.slice(1).map((r) => r[attIdx])).toEqual([
      'PRESENT', 'ABSENT', 'NOT_MARKED', 'Attended', 'Not Attended', 'Not Marked',
    ]);

    const res = migrateClassSessionsAttendanceStatus(false, ss);
    expect(res.dryRun).toBe(false);
    expect(res.wouldChange).toBe(3);
    expect(res.changed).toBe(3);
    expect(res.afterCounts).toEqual({
      Attended: 2,
      'Not Attended': 2,
      'Not Marked': 2,
    });
    expect(sheet.rows.slice(1).map((r) => r[attIdx])).toEqual([
      'Attended', 'Not Attended', 'Not Marked', 'Attended', 'Not Attended', 'Not Marked',
    ]);
    expect(sheet.bgs).toEqual(initialBgs);
    expect(sheet.rows).toHaveLength(7);
  });
});
