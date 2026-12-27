import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

const require = createRequire(import.meta.url);
const LibraryProvider = require('../../02-backend/apps-script/library/LibrarySpreadsheetProvider.gs');
const LibraryRepo = require('../../02-backend/apps-script/library/LibraryRepository.gs');
const LibraryService = require('../../02-backend/apps-script/library/LibraryService.gs');
const OperationRouter = require('../../02-backend/apps-script/api/OperationRouter.gs');
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');

const LIBRARY_MASTER_TABS = [
  'Culture & Values',
  'Worksheets',
  'Coding',
  'Science',
  'Social Science',
  'Chess',
  'Math',
  'Phonics',
  'Reading',
  'Creative Writing',
  'Grammar & Language',
  'Speaking & Vocabulary',
];

const RESERVED_CACHE_NAMES = [
  'Students',
  'ClassSessions',
  'Payments',
  'Packages',
  'ExternalCalendar',
  'ExternalCalendars',
  'ExternalCalendarEvents',
];

function makeLibraryMock(): MockSpreadsheet {
  const ss = new MockSpreadsheet();

  const math = ss.insertSheet('Math');
  math.rows = [
    ['  Grade  ', '', ' Lesson ', 'Order', 'Link', 'Date', '   ', ''],
    ['Grade 1', 'note', '  Addition  ', 1, 'https://www.canva.com/design/1', new Date('2026-01-15T00:00:00.000Z'), '', ''],
    ['', '', '   ', '', '', '', '', ''],
    ['KG', 'x', 'Counting', 2, 'https://drive.google.com/file/d/abc', '', '', ''],
  ];

  const empty = ss.insertSheet('Phonics');
  empty.rows = [['Level', 'Lesson']];

  const blankSheet = ss.insertSheet('BlankTab');
  blankSheet.rows = [];

  const coding = ss.insertSheet('Coding');
  coding.rows = [
    ['Level', 'Project', 'URL'],
    ['Level 0', 'Scratch Addition Game', 'https://example.org/scratch'],
    ['Level 1', 'Python Loops', 'https://example.org/loops'],
  ];

  return ss;
}

describe('Library Master Backend', () => {
  let prevSpreadsheetApp: unknown;
  let prevPropertiesService: unknown;
  let prevCacheService: unknown;
  let libSs: MockSpreadsheet;
  let canonicalSs: MockSpreadsheet;

  beforeEach(() => {
    prevSpreadsheetApp = (globalThis as any).SpreadsheetApp;
    prevPropertiesService = (globalThis as any).PropertiesService;
    prevCacheService = (globalThis as any).CacheService;
    (globalThis as any).CacheService = undefined;
    libSs = makeLibraryMock();
    canonicalSs = new MockSpreadsheet();
    canonicalSs.insertSheet('Students').rows = [['student_id', 'name'], ['s1', 'Alice']];
    SpreadsheetProvider.setMockSpreadsheet(canonicalSs);
    LibraryProvider.setMockLibrarySpreadsheet(libSs);
  });

  afterEach(() => {
    LibraryProvider.setMockLibrarySpreadsheet(null);
    SpreadsheetProvider.setMockSpreadsheet(null);
    (globalThis as any).SpreadsheetApp = prevSpreadsheetApp;
    (globalThis as any).PropertiesService = prevPropertiesService;
    (globalThis as any).CacheService = prevCacheService;
    vi.restoreAllMocks();
  });

  it('registers read-only library operations on OperationRouter and removes LIBRARY_SPREADSHEET_ID_DEFAULT', () => {
    const ops = OperationRouter.getRegisteredOperations();
    expect(ops).toContain('library.get');
    expect(ops).toContain('library.list');
    expect(ops).toContain('library.search');
    expect('LIBRARY_SPREADSHEET_ID_DEFAULT' in LibraryProvider).toBe(false);
  });

  it('reads tabs from metadata only with zero data-row reads, trimmed headers, interior empties kept, and empty tab count 0', () => {
    const dataRangeSpies = libSs.getSheets().map((sheet) => vi.spyOn(sheet, 'getDataRange'));
    const rangeSpies = libSs.getSheets().map((sheet) => vi.spyOn(sheet, 'getRange'));

    const res = OperationRouter.routeOperation({ operation: 'library.get', payload: {}, spreadsheet: canonicalSs });
    expect(res.success).toBe(true);
    expect(res.data.tabs).toEqual([
      {
        name: 'Math',
        row_count: 3, // used-row count max(0, lastRow - 1) includes blank interior row
        headers: ['Grade', '', 'Lesson', 'Order', 'Link', 'Date'],
      },
      {
        name: 'Phonics',
        row_count: 0,
        headers: ['Level', 'Lesson'],
      },
      {
        name: 'BlankTab',
        row_count: 0,
        headers: [],
      },
      {
        name: 'Coding',
        row_count: 2,
        headers: ['Level', 'Project', 'URL'],
      },
    ]);

    for (const spy of dataRangeSpies) expect(spy).not.toHaveBeenCalled();
    for (const spy of rangeSpies) {
      for (const call of spy.mock.calls) {
        expect(call[2]).toBe(1); // numRows must strictly be 1 (header row only)
      }
    }
    expect(rangeSpies[2]).not.toHaveBeenCalled(); // BlankTab has lastColumn 0
  });

  it('reports full used-row count on huge tabs without reading data rows or truncating, and caches strip for 300s', () => {
    const hugeSs = new MockSpreadsheet();
    const hugeSheet = hugeSs.insertSheet('Huge');
    hugeSheet.rows = [['Grade', 'Lesson']];
    for (let i = 1; i <= 8000; i++) hugeSheet.rows.push(['Grade 1', `Lesson ${i}`]);
    const drSpy = vi.spyOn(hugeSheet, 'getDataRange');
    const rSpy = vi.spyOn(hugeSheet, 'getRange');

    const store: Record<string, string> = {};
    const putSpy = vi.fn((k: string, v: string, _ttl: number) => { store[k] = v; });
    const getSpy = vi.fn((k: string) => store[k] || null);
    (globalThis as any).CacheService = { getScriptCache: () => ({ get: getSpy, put: putSpy }) };
    (globalThis as any).PropertiesService = {
      getScriptProperties: () => ({ getProperty: (k: string) => (k === 'LIBRARY_SPREADSHEET_ID' ? 'lib-test-id' : null) }),
    };
    const openSpy = vi.fn(() => hugeSs);
    (globalThis as any).SpreadsheetApp = { openById: openSpy };
    LibraryProvider.setMockLibrarySpreadsheet(null);

    const first = LibraryService.LibrarySvc_get();
    expect(first.success).toBe(true);
    expect(first.data.tabs).toEqual([{ name: 'Huge', row_count: 8000, headers: ['Grade', 'Lesson'] }]);
    expect(drSpy).not.toHaveBeenCalled();
    expect(rSpy).toHaveBeenCalledTimes(1);
    expect(rSpy.mock.calls[0][2]).toBe(1);
    expect(putSpy).toHaveBeenCalledTimes(1);
    expect(putSpy.mock.calls[0][0]).toBe(`${LibraryService.LIBRARY_TABS_CACHE_PREFIX}lib-test-id`);
    expect(putSpy.mock.calls[0][2]).toBe(300);
    expect(putSpy.mock.calls[0][0].startsWith('sheet_data_')).toBe(false);
    expect(openSpy).toHaveBeenCalledTimes(1);

    const second = LibraryService.LibrarySvc_get();
    expect(second.success).toBe(true);
    expect(second.data.tabs).toEqual([{ name: 'Huge', row_count: 8000, headers: ['Grade', 'Lesson'] }]);
    expect(openSpy).toHaveBeenCalledTimes(1); // warm call did not reopen spreadsheet
  });

  it('maps rows aligned to headers, skips empty rows, trims strings, converts Dates to ISO, keeps numbers as numbers', () => {
    const res = OperationRouter.routeOperation({
      operation: 'library.list',
      payload: { tab: 'Math' },
      spreadsheet: canonicalSs,
    });
    expect(res.success).toBe(true);
    expect(res.data.tab).toBe('Math');
    expect(res.data.truncated).toBe(false);
    expect(res.data.row_count).toBe(2);
    expect(res.data.headers).toEqual(['Grade', '', 'Lesson', 'Order', 'Link', 'Date']);
    expect(res.data.rows).toEqual([
      ['Grade 1', 'note', 'Addition', 1, 'https://www.canva.com/design/1', '2026-01-15T00:00:00.000Z'],
      ['KG', 'x', 'Counting', 2, 'https://drive.google.com/file/d/abc', ''],
    ]);
    expect(typeof res.data.rows[0][3]).toBe('number');
  });

  it('returns LIBRARY_TAB_NOT_FOUND for unknown tabs', () => {
    const res = OperationRouter.routeOperation({
      operation: 'library.list',
      payload: { tab: 'Nonexistent Tab' },
      spreadsheet: canonicalSs,
    });
    expect(res.success).toBe(false);
    expect(res.code).toBe('LIBRARY_TAB_NOT_FOUND');
  });

  it('caps library.list at 6000 rows and sets truncated true', () => {
    const bigSs = new MockSpreadsheet();
    const sheet = bigSs.insertSheet('Huge');
    const rows: any[][] = [['Grade', 'Lesson']];
    for (let i = 1; i <= 6005; i++) {
      rows.push(['Grade 1', `Lesson ${i}`]);
    }
    sheet.rows = rows;
    LibraryProvider.setMockLibrarySpreadsheet(bigSs);

    const res = LibraryRepo.Library_readRows(bigSs, 'Huge');
    expect(res.rows.length).toBe(6000);
    expect(res.truncated).toBe(true);
    expect(res.row_count).toBe(6005);
    expect(res.rows[0]).toEqual(['Grade 1', 'Lesson 1']);
    expect(res.rows[5999]).toEqual(['Grade 1', 'Lesson 6000']);
  });

  it('searches across tabs case-insensitively, enforces 2-char min, and caps matches at 300 while reporting true total_matches', () => {
    const shortRes = OperationRouter.routeOperation({ operation: 'library.search', payload: { query: 'a' } });
    expect(shortRes.success).toBe(false);
    expect(shortRes.code).toBe('LIBRARY_EMPTY_QUERY');

    const emptyRes = OperationRouter.routeOperation({ operation: 'library.search', payload: { query: '   ' } });
    expect(emptyRes.success).toBe(false);
    expect(emptyRes.code).toBe('LIBRARY_EMPTY_QUERY');

    const matchRes = OperationRouter.routeOperation({ operation: 'library.search', payload: { query: 'ADDITION' } });
    expect(matchRes.success).toBe(true);
    expect(matchRes.data.total_matches).toBe(2);
    expect(matchRes.data.matches.map((m: any) => m.tab)).toEqual(['Math', 'Coding']);
    expect(matchRes.data.matches[0].row.length).toBe(6);
    expect(matchRes.data.matches[1].row.length).toBe(3);

    const capSs = new MockSpreadsheet();
    const s = capSs.insertSheet('Big');
    const data: any[][] = [['Title']];
    for (let i = 1; i <= 350; i++) data.push([`Match item ${i}`]);
    s.rows = data;
    LibraryProvider.setMockLibrarySpreadsheet(capSs);

    const cappedRes = LibraryService.LibrarySvc_search({ query: 'match item' });
    expect(cappedRes.success).toBe(true);
    expect(cappedRes.data.matches.length).toBe(300);
    expect(cappedRes.data.total_matches).toBe(350);
  });

  it('fails with LIBRARY_NOT_CONFIGURED naming LIBRARY_SPREADSHEET_ID when property is missing, empty, whitespace, or openById throws', () => {
    LibraryProvider.setMockLibrarySpreadsheet(null);
    const openSpy = vi.fn(() => { throw new Error('Access denied'); });
    const activeSpy = vi.fn(() => canonicalSs);
    (globalThis as any).SpreadsheetApp = { openById: openSpy, getActiveSpreadsheet: activeSpy };

    for (const val of [null, '', '   ']) {
      (globalThis as any).PropertiesService = {
        getScriptProperties: () => ({ getProperty: () => val }),
      };
      const missingRes = OperationRouter.routeOperation({ operation: 'library.get', payload: {}, spreadsheet: canonicalSs });
      expect(missingRes.success).toBe(false);
      expect(missingRes.code).toBe('LIBRARY_NOT_CONFIGURED');
      expect(missingRes.message).toContain('LIBRARY_SPREADSHEET_ID');
    }
    expect(openSpy).not.toHaveBeenCalled();

    (globalThis as any).PropertiesService = {
      getScriptProperties: () => ({ getProperty: (k: string) => (k === 'LIBRARY_SPREADSHEET_ID' ? 'broken-id' : null) }),
    };
    const throwRes = OperationRouter.routeOperation({ operation: 'library.get', payload: {}, spreadsheet: canonicalSs });
    expect(throwRes.success).toBe(false);
    expect(throwRes.code).toBe('LIBRARY_NOT_CONFIGURED');
    expect(throwRes.message).toContain('LIBRARY_SPREADSHEET_ID');
    expect(activeSpy).not.toHaveBeenCalled();
  });

  it('guards against SheetCache key collisions between Library Master tabs and canonical/external tabs', () => {
    const reserved = new Set(RESERVED_CACHE_NAMES);
    for (const tabName of LIBRARY_MASTER_TABS) {
      expect(reserved.has(tabName)).toBe(false);
    }
  });
});
