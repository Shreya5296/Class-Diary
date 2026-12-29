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

  it('reads each tab once through SheetCache_getRows, counts rows with content in any column, trims headers, excludes empty rows, and keeps empty tab count 0', () => {
    const sheets = libSs.getSheets();
    const getDataSpies = sheets.map((sheet) => vi.spyOn(sheet, 'getData'));
    const rangeSpies = sheets.map((sheet) => vi.spyOn(sheet, 'getRange'));
    const sheetCacheMod = require('../../02-backend/apps-script/sheets/SheetCache.gs');
    const prevGlobal = (globalThis as any).SheetCache_getRows;
    const cacheRowsSpy = vi.fn((sheet: any) => sheetCacheMod.SheetCache_getRows(sheet));
    (globalThis as any).SheetCache_getRows = cacheRowsSpy;

    try {
      const res = OperationRouter.routeOperation({ operation: 'library.get', payload: {}, spreadsheet: canonicalSs });
      expect(res.success).toBe(true);
      expect(res.data.tabs).toEqual([
        {
          name: 'Math',
          row_count: 2, // interior blank row excluded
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

      // Exactly one SheetCache_getRows call per sheet and zero direct getRange reads
      expect(cacheRowsSpy).toHaveBeenCalledTimes(sheets.length);
      for (let i = 0; i < sheets.length; i++) {
        expect(cacheRowsSpy).toHaveBeenNthCalledWith(i + 1, sheets[i]);
        expect(getDataSpies[i]).toHaveBeenCalledTimes(1);
        expect(rangeSpies[i]).not.toHaveBeenCalled();
      }

      // Calling library.list on every tab reuses cached rows (no second sheet read) and matches row_count
      for (const tab of res.data.tabs) {
        const listed = LibraryService.LibrarySvc_list({ tab: tab.name });
        expect(listed.success).toBe(true);
        expect(listed.data.row_count).toBe(tab.row_count);
        expect(listed.data.headers).toEqual(tab.headers);
      }
      for (const spy of getDataSpies) {
        expect(spy).toHaveBeenCalledTimes(1);
      }
    } finally {
      (globalThis as any).SheetCache_getRows = prevGlobal;
    }
  });

  it('counts rows when column A is blank or only some cells are filled, and matches library.list row_count identically', () => {
    const sparseSs = new MockSpreadsheet();
    const worksheets = sparseSs.insertSheet('Worksheets');
    worksheets.rows = [
      ['Course', 'Level', 'Topic'],
      ['', 'Level 1', 'Shapes'],
      ['', '', 'Only topic'],
      ['   ', '   ', '\t'],
      ['', 0, ''],
      ['', '', new Date('2026-02-01T00:00:00.000Z')],
    ];

    const culture = sparseSs.insertSheet('Culture & Values');
    culture.rows = [
      ['Course', 'Level', 'Lesson'],
      ['Moral Science', 'Grade 1', 'Kindness'],
      ['', 'Grade 2', 'Sharing'],
      ['', 'Grade 3', ''],
    ];

    const trailing = sparseSs.insertSheet('Trailing');
    trailing.rows = [['Grade', 'Lesson']];
    for (let i = 1; i <= 160; i++) trailing.rows.push(['', `Story ${i}`]);
    trailing.rows.push(['', '   ']);
    trailing.rows.push(['', '']);

    const ws = sparseSs.insertSheet('Whitespace');
    ws.rows = [['Title', 'Note'], ['   ', ''], ['\t\n', ''], ['', '']];

    const extraOutsideHeaders = sparseSs.insertSheet('ExtraCol');
    extraOutsideHeaders.rows = [
      ['Course', 'Level'],
      ['', ''],
      ['', '', 'ignored outside headers'],
      ['', 'Level 0'],
    ];

    LibraryProvider.setMockLibrarySpreadsheet(sparseSs);
    const strip = LibraryService.LibrarySvc_get();
    expect(strip.success).toBe(true);
    expect(strip.data.tabs).toEqual([
      { name: 'Worksheets', row_count: 4, headers: ['Course', 'Level', 'Topic'] },
      { name: 'Culture & Values', row_count: 3, headers: ['Course', 'Level', 'Lesson'] },
      { name: 'Trailing', row_count: 160, headers: ['Grade', 'Lesson'] },
      { name: 'Whitespace', row_count: 0, headers: ['Title', 'Note'] },
      { name: 'ExtraCol', row_count: 1, headers: ['Course', 'Level'] },
    ]);

    for (const tab of strip.data.tabs) {
      const listed = LibraryService.LibrarySvc_list({ tab: tab.name });
      expect(listed.success).toBe(true);
      expect(listed.data.row_count).toBe(tab.row_count);
    }
  });

  it('reports full count on huge tabs with one cached read and no truncation, and caches strip for 300s', () => {
    const hugeSs = new MockSpreadsheet();
    const hugeSheet = hugeSs.insertSheet('Huge');
    hugeSheet.rows = [['Grade', 'Lesson']];
    for (let i = 1; i <= 8000; i++) hugeSheet.rows.push([i % 2 === 0 ? '' : 'Grade 1', `Lesson ${i}`]);
    const dataSpy = vi.spyOn(hugeSheet, 'getData');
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
    expect(dataSpy).toHaveBeenCalledTimes(1);
    expect(rSpy).not.toHaveBeenCalled();
    expect(putSpy).toHaveBeenCalledWith(
      `${LibraryService.LIBRARY_TABS_CACHE_PREFIX}lib-test-id`,
      JSON.stringify([{ name: 'Huge', row_count: 8000, headers: ['Grade', 'Lesson'] }]),
      300
    );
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
    expect(cappedRes.data.offset).toBe(0);
    expect(cappedRes.data.matches.length).toBe(300);
    expect(cappedRes.data.total_matches).toBe(350);
    expect(cappedRes.data.matches[0].row).toEqual(['Match item 1']);
    expect(cappedRes.data.matches[299].row).toEqual(['Match item 300']);

    const pageTwo = LibraryService.LibrarySvc_search({ query: 'match item', offset: 300 });
    expect(pageTwo.success).toBe(true);
    expect(pageTwo.data.offset).toBe(300);
    expect(pageTwo.data.matches.length).toBe(50);
    expect(pageTwo.data.total_matches).toBe(350);
    expect(pageTwo.data.matches[0].row).toEqual(['Match item 301']);
    expect(pageTwo.data.matches[49].row).toEqual(['Match item 350']);

    const pastEnd = LibraryService.LibrarySvc_search({ query: 'match item', offset: 999 });
    expect(pastEnd.success).toBe(true);
    expect(pastEnd.data.offset).toBe(999);
    expect(pastEnd.data.matches).toEqual([]);
    expect(pastEnd.data.total_matches).toBe(350);

    for (const badOffset of [-5, 'abc', NaN, Infinity, null, undefined]) {
      const normalized = LibraryService.LibrarySvc_search({ query: 'match item', offset: badOffset });
      expect(normalized.success).toBe(true);
      expect(normalized.data.offset).toBe(0);
      expect(normalized.data.matches.length).toBe(300);
      expect(normalized.data.matches[0].row).toEqual(['Match item 1']);
    }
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
