import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import { SheetCache_getRows } from '../../02-backend/apps-script/sheets/SheetCache.gs';
// @ts-ignore
import { onEdit } from '../../02-backend/apps-script/sheets/SheetRowColorService.gs';

describe('onEdit cache invalidation for manual spreadsheet edits', () => {
  let mockCacheStore: Record<string, string>;
  let ss: MockSpreadsheet;

  beforeEach(() => {
    mockCacheStore = {};
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => (key in mockCacheStore ? mockCacheStore[key] : null),
        getAll: (keys: string[]) => {
          const out: Record<string, string> = {};
          for (const k of keys) {
            if (k in mockCacheStore) out[k] = mockCacheStore[k];
          }
          return out;
        },
        put: (key: string, val: string, _ttl: number) => {
          mockCacheStore[key] = val;
        },
        remove: (key: string) => {
          delete mockCacheStore[key];
        },
        removeAll: (keys: string[]) => {
          for (const k of keys) delete mockCacheStore[k];
        },
      }),
    };
    ss = new MockSpreadsheet();
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
  });

  it('clears Students cache and timestamp on manual cell edit so next read sees the edited value', () => {
    const studentsRows = [
      ['student_id', 'student_name', 'status', 'c4', 'c5', 'c6', 'c7', 'subject'],
      ['STU_1', 'A', 'ACTIVE', '', '', '', '', 'English'],
      ['STU_2', 'B', 'ACTIVE', '', '', '', '', 'Science'],
      ['STU_3', 'C', 'ACTIVE', '', '', '', '', 'History'],
      ['STU_4', 'D', 'ACTIVE', '', '', '', '', 'Geography'],
      ['STU_5', 'E', 'ACTIVE', '', '', '', '', 'Math'],
    ];
    const studentsSheet = ss.insertSheet('Students');
    studentsSheet.rows = studentsRows.map((r) => [...r]);
    (studentsSheet as any).getParent = () => ss;

    const getDataSpy = vi.spyOn(studentsSheet, 'getData');
    const initial = SheetCache_getRows(studentsSheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1);
    expect(initial[5][7]).toBe('Math');
    expect(mockCacheStore['sheet_data_Students']).toBeDefined();
    expect(mockCacheStore['sheet_data_Students__t']).toBeDefined();

    // Also warm another sheet to verify only the edited sheet is cleared
    const sessionsSheet = ss.insertSheet('ClassSessions');
    sessionsSheet.rows = [['session_id', 'attendance_status'], ['CS_1', 'NOT_MARKED']];
    SheetCache_getRows(sessionsSheet);
    expect(mockCacheStore['sheet_data_ClassSessions']).toBeDefined();

    // Simulate hand edit to Students!H6
    studentsSheet.rows[5][7] = 'Math (ZZ edit test)';
    onEdit({
      range: {
        getSheet: () => studentsSheet,
        getRow: () => 6,
        getNumRows: () => 1,
        getColumn: () => 8,
      },
      oldValue: 'Math',
    });

    expect(mockCacheStore['sheet_data_Students']).toBeUndefined();
    expect(mockCacheStore['sheet_data_Students__t']).toBeUndefined();
    expect(mockCacheStore['sheet_data_ClassSessions']).toBeDefined();

    delete (studentsSheet as any)._cachedRows;
    const afterEdit = SheetCache_getRows(studentsSheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(2);
    expect(afterEdit[5][7]).toBe('Math (ZZ edit test)');
  });

  it('invalidates the edited sheet even if recolouring throws', () => {
    const csSheet = ss.insertSheet('ClassSessions');
    csSheet.rows = [
      ['session_id', 'attendance_status', 'session_status'],
      ['CS_1', 'NOT_MARKED', 'SCHEDULED'],
    ];
    SheetCache_getRows(csSheet);
    expect(mockCacheStore['sheet_data_ClassSessions']).toBeDefined();
    expect(mockCacheStore['sheet_data_ClassSessions__t']).toBeDefined();

    const origGetRange = csSheet.getRange.bind(csSheet);
    csSheet.getRange = () => { throw new Error('recolor failed'); };

    expect(() => onEdit({
      range: {
        getSheet: () => csSheet,
        getRow: () => 2,
        getNumRows: () => 1,
        getColumn: () => 2,
      },
    })).not.toThrow();

    expect(mockCacheStore['sheet_data_ClassSessions']).toBeUndefined();
    expect(mockCacheStore['sheet_data_ClassSessions__t']).toBeUndefined();
    csSheet.getRange = origGetRange;
  });

  it('invalidates Payments and Packages sheets when edited directly', () => {
    for (const sheetName of ['Payments', 'Packages']) {
      const s = ss.insertSheet(sheetName);
      s.rows = [['id', 'student_id', 'amount'], ['1', 'STU_1', 100]];
      (s as any).getParent = () => ss;
      SheetCache_getRows(s);
      expect(mockCacheStore[`sheet_data_${sheetName}`]).toBeDefined();
      expect(mockCacheStore[`sheet_data_${sheetName}__t`]).toBeDefined();

      onEdit({
        range: {
          getSheet: () => s,
          getRow: () => 2,
          getNumRows: () => 1,
          getColumn: () => 3,
        },
      });

      expect(mockCacheStore[`sheet_data_${sheetName}`]).toBeUndefined();
      expect(mockCacheStore[`sheet_data_${sheetName}__t`]).toBeUndefined();
    }
  });
});
