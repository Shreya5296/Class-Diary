import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const ClassRepository = require('../../02-backend/apps-script/classes/ClassRepository.gs');
const ReportService = require('../../02-backend/apps-script/reports/ReportService.gs');

function makeSortableSheet(initialRows: any[][], initialBgs?: string[][]) {
  const sheet: any = {
    name: 'ClassSessions',
    rows: initialRows.map((r) => [...r]),
    bgs: initialBgs
      ? initialBgs.map((r) => [...r])
      : initialRows.map((r) => r.map(() => '#FFFFFF')),
    getName: () => 'ClassSessions',
    getLastRow: () => sheet.rows.length,
    getLastColumn: () => (sheet.rows[0] ? sheet.rows[0].length : 0),
    getData: () => sheet.rows,
    getDataRange: () => ({
      getValues: () => sheet.rows.map((r: any[]) => [...r]),
      getBackgrounds: () => sheet.bgs.map((r: string[]) => [...r]),
      setBackgrounds: (b: string[][]) => { sheet.bgs = b.map((r) => [...r]); }
    }),
    insertRowBefore: (rowNum: number) => {
      const len = sheet.rows[0].length;
      sheet.rows.splice(rowNum - 1, 0, Array(len).fill(''));
      sheet.bgs.splice(rowNum - 1, 0, Array(len).fill('#FFFFFF'));
    },
    appendRow: (row: any[]) => {
      sheet.rows.push([...row]);
      sheet.bgs.push(row.map(() => '#FFFFFF'));
    },
    getRange: (row: number, col: number, numRows = 1, numCols = 1) => ({
      getValues: () => {
        const out: any[][] = [];
        for (let r = 0; r < numRows; r++) {
          const src = sheet.rows[row - 1 + r] || [];
          out.push(Array.from({ length: numCols }, (_, c) => (src[col - 1 + c] !== undefined ? src[col - 1 + c] : '')));
        }
        return out;
      },
      setValues: (vals: any[][]) => {
        for (let r = 0; r < vals.length; r++) {
          for (let c = 0; c < vals[r].length; c++) {
            sheet.rows[row - 1 + r][col - 1 + c] = vals[r][c];
          }
        }
      },
      getBackgrounds: () => {
        const out: string[][] = [];
        for (let r = 0; r < numRows; r++) {
          const src = sheet.bgs[row - 1 + r] || [];
          out.push(Array.from({ length: numCols }, (_, c) => src[col - 1 + c] || '#FFFFFF'));
        }
        return out;
      },
      setBackgrounds: (b: string[][]) => {
        for (let r = 0; r < b.length; r++) {
          for (let c = 0; c < b[r].length; c++) {
            sheet.bgs[row - 1 + r][col - 1 + c] = b[r][c];
          }
        }
      },
      setBackground: (color: string) => {
        for (let r = 0; r < numRows; r++) {
          for (let c = 0; c < numCols; c++) {
            sheet.bgs[row - 1 + r][col - 1 + c] = color;
          }
        }
      }
    })
  };
  return sheet;
}

describe('ClassSessions sorted by date', () => {
  const header = ['student_id', 'student_name', 'schedule_date', 'schedule_time', 'attendance_status', 'session_status', 'deduct_class', 'cancellation_reason', 'session_notes'];

  it('sorts stably by date ASC, time ASC, student_name ASC preserving row colors and session IDs', () => {
    const cs = makeSortableSheet(
      [
        header,
        ['S2', 'Zara', '2026-05-10', '10:00', 'PRESENT', 'COMPLETED', true, '', 'n1'],
        ['S1', 'Aarav', '2026-05-10', '10:00', 'ABSENT', 'COMPLETED', false, '', 'n2'],
        ['S3', 'Mia', '2026-02-01', '14:00', 'PRESENT', 'COMPLETED', true, '', 'n3'],
        ['S4', 'Leo', '2026-05-10', '09:00', 'NOT_MARKED', 'SCHEDULED', false, '', 'n4']
      ],
      [
        Array(9).fill('#E5E7EB'),
        Array(9).fill('#DCFCE7'),
        Array(9).fill('#FEE2E2'),
        Array(9).fill('#DCFCE7'),
        Array(9).fill('#FFFFFF')
      ]
    );
    const ss = { getSheetByName: (n: string) => (n === 'ClassSessions' ? cs : null) };

    const res = ClassRepository.Classes_sortSheetByDate(ss);
    expect(res.success).toBe(true);
    expect(res.data.rowCountBefore).toBe(4);
    expect(res.data.rowCountAfter).toBe(4);
    expect(res.data.sorted).toBe(true);
    expect(res.data.idsMatch).toBe(true);

    expect(cs.rows[0]).toEqual(header);
    expect(cs.rows.slice(1).map((r: any[]) => `${r[2]} ${r[3]} ${r[1]}`)).toEqual([
      '01/02/2026 2:00 PM Mia',
      '10/05/2026 9:00 AM Leo',
      '10/05/2026 10:00 AM Aarav',
      '10/05/2026 10:00 AM Zara'
    ]);
    // Colours traveled with their rows!
    expect(cs.bgs.slice(1).map((r: string[]) => r[0])).toEqual([
      '#DCFCE7',
      '#FFFFFF',
      '#FEE2E2',
      '#DCFCE7'
    ]);
  });

  it('inserts a new middle-date class directly at its sorted row position without re-sorting', () => {
    const cs = makeSortableSheet([
      header,
      ['S1', 'Aarav', '2026-01-10', '10:00', 'PRESENT', 'COMPLETED', true, '', ''],
      ['S1', 'Aarav', '2026-06-10', '10:00', 'NOT_MARKED', 'SCHEDULED', false, '', '']
    ]);
    const ss = { getSheetByName: (n: string) => (n === 'ClassSessions' ? cs : null) };

    ClassRepository.Classes_insert(ss, {
      student_id: 'S2',
      student_name: 'Bella',
      schedule_date: '2026-03-15',
      schedule_time: '11:00',
      attendance_status: 'NOT_MARKED',
      session_status: 'SCHEDULED',
      deduct_class: false
    });

    expect(cs.rows.length).toBe(4);
    expect(cs.rows[1][2]).toBe('2026-01-10');
    expect(cs.rows[2][1]).toBe('Bella');
    expect(cs.rows[2][2]).toBe('15/03/2026');
    expect(cs.rows[3][2]).toBe('2026-06-10');
  });

  it('does not expose physical ClassSessions _rowIndex in page.classes payload', () => {
    const cs = makeSortableSheet([
      header,
      ['S1', 'Aarav', '2026-12-20', '10:00', 'PRESENT', 'COMPLETED', true, '', '']
    ]);
    const stu = makeSortableSheet([
      ['student_id', 'student_name', 'status'],
      ['S1', 'Aarav', 'ACTIVE']
    ]);
    const pkg = makeSortableSheet([
      ['student_id', 'student_name', 'plan_type', 'currency', 'package_price', 'per_class', 'classes_purchased', 'start_date', 'end_date', 'next_due_date', 'class_duration', 'class_schedule'],
      ['S1', 'Aarav', 'Fixed', 'INR', 10000, 1000, 10, '2026-12-01', '2027-02-01', '', 60, '']
    ]);
    const ss = {
      getSheetByName: (n: string) => (n === 'ClassSessions' ? cs : n === 'Students' ? stu : n === 'Packages' ? pkg : null)
    };
    const res = ReportService.Reports_getPageClasses(ss, { all: true }).data;
    expect(res.classes[0]._rowIndex).toBeUndefined();
    expect(res.classes[0].session_id).toBe('S1__2026-12-20__10:00');
  });

  it('repairs Excel/Sheets serial numbers back to canonical DD/MM/YYYY and h:mm AM/PM while sorting', () => {
    const cs = makeSortableSheet([
      header,
      ['S1', 'Seerat', 46041, 0.75, 'PRESENT', 'COMPLETED', true, '', ''],
      ['S1', 'Seerat', 46046, 0.4166666666666667, 'PRESENT', 'COMPLETED', true, '', ''],
      ['S2', 'Akshara', '2026-06-10', '14:00', 'PRESENT', 'COMPLETED', true, '', '']
    ]);
    const ss = { getSheetByName: (n: string) => (n === 'ClassSessions' ? cs : null) };
    const res = ClassRepository.Classes_sortSheetByDate(ss);
    expect(res.success).toBe(true);
    expect(res.data.sorted).toBe(true);
    expect(res.data.idsMatch).toBe(true);
    expect(cs.rows[1][2]).toBe('19/01/2026');
    expect(cs.rows[1][3]).toBe('6:00 PM');
    expect(cs.rows[2][2]).toBe('24/01/2026');
    expect(cs.rows[2][3]).toBe('10:00 AM');
    expect(cs.rows[3][2]).toBe('10/06/2026');
    expect(cs.rows[3][3]).toBe('2:00 PM');
  });
});
