import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createRequire } from 'node:module';
import { MockSpreadsheet, MockRichTextValue } from '../mocks/MockSpreadsheet';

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
  let prevLockService: unknown;
  let libSs: MockSpreadsheet;
  let canonicalSs: MockSpreadsheet;

  function makeRichTextBuilder() {
    let txt = '';
    let url: string | null = null;
    const builder: any = {
      setText(t: string) { txt = t; return builder; },
      setLinkUrl(u: string) { url = u; return builder; },
      build() { return new MockRichTextValue(txt, url); },
    };
    return builder;
  }

  beforeEach(() => {
    prevSpreadsheetApp = (globalThis as any).SpreadsheetApp;
    prevPropertiesService = (globalThis as any).PropertiesService;
    prevCacheService = (globalThis as any).CacheService;
    prevLockService = (globalThis as any).LockService;
    (globalThis as any).CacheService = undefined;
    (globalThis as any).LockService = {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {},
      }),
    };
    (globalThis as any).SpreadsheetApp = {
      newRichTextValue: makeRichTextBuilder,
    };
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
    (globalThis as any).LockService = prevLockService;
    vi.restoreAllMocks();
  });

  it('registers library operations on OperationRouter and removes LIBRARY_SPREADSHEET_ID_DEFAULT', () => {
    const ops = OperationRouter.getRegisteredOperations();
    expect(ops).toContain('library.get');
    expect(ops).toContain('library.list');
    expect(ops).toContain('library.count');
    expect(ops).toContain('library.search');
    expect(ops).toContain('library.addRow');
    expect(ops).toContain('library.updateRow');
    expect(ops).toContain('library.addTab');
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
          grade_column: { index: 0, label: 'Grade' },
          grade_values: ['KG', 'Grade 1'],
          level_values: [],
          course_values: [],
        },
        {
          name: 'Phonics',
          row_count: 0,
          headers: ['Level', 'Lesson'],
          grade_column: { index: 0, label: 'Level' },
          grade_values: [],
          level_values: [],
          course_values: [],
        },
        {
          name: 'BlankTab',
          row_count: 0,
          headers: [],
          grade_column: null,
          grade_values: [],
        },
        {
          name: 'Coding',
          row_count: 2,
          headers: ['Level', 'Project', 'URL'],
          grade_column: { index: 0, label: 'Level' },
          grade_values: ['Level 0', 'Level 1'],
          level_values: ['Level 0', 'Level 1'],
          course_values: [],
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
      ['', 0, 'Zero'],
      ['', '', new Date('2026-02-01T00:00:00.000Z')],
    ];

    const culture = sparseSs.insertSheet('Culture & Values');
    culture.rows = [
      ['Course', 'Level', 'Lesson'],
      ['Moral Science', 'Grade 1', 'Kindness'],
      ['', 'Grade 2', 'Sharing'],
      ['', 'Grade 3', 'Honesty'],
      ['', 'Grade 3', ''],
      ['', '\u200B', ''],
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
      { name: 'Worksheets', row_count: 4, headers: ['Course', 'Level', 'Topic'], grade_column: { index: 1, label: 'Level' }, grade_values: ['Level 1', '0'], level_values: ['Level 1', '0'], course_values: [] },
      { name: 'Culture & Values', row_count: 3, headers: ['Course', 'Level', 'Lesson'], grade_column: { index: 1, label: 'Level' }, grade_values: ['Grade 1', 'Grade 2', 'Grade 3'], level_values: ['Grade 1', 'Grade 2', 'Grade 3'], course_values: ['Moral Science'] },
      { name: 'Trailing', row_count: 160, headers: ['Grade', 'Lesson'], grade_column: { index: 0, label: 'Grade' }, grade_values: [], level_values: [], course_values: [] },
      { name: 'Whitespace', row_count: 0, headers: ['Title', 'Note'], grade_column: null, grade_values: [], level_values: [], course_values: [] },
      { name: 'ExtraCol', row_count: 1, headers: ['Course', 'Level'], grade_column: { index: 1, label: 'Level' }, grade_values: ['Level 0'], level_values: ['Level 0'], course_values: [] },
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

    const expectedTab = [{ name: 'Huge', row_count: 8000, headers: ['Grade', 'Lesson'], grade_column: { index: 0, label: 'Grade' }, grade_values: ['Grade 1'], level_values: [], course_values: [] }];
    const first = LibraryService.LibrarySvc_get();
    expect(first.success).toBe(true);
    expect(first.data.tabs).toEqual(expectedTab);
    expect(dataSpy).toHaveBeenCalledTimes(1);
    expect(rSpy).not.toHaveBeenCalled();
    expect(putSpy).toHaveBeenCalledWith(
      `${LibraryService.LIBRARY_TABS_CACHE_PREFIX}lib-test-id`,
      JSON.stringify(expectedTab),
      LibraryService.LIBRARY_TABS_CACHE_TTL_SECONDS
    );
    expect(openSpy).toHaveBeenCalledTimes(1);

    const second = LibraryService.LibrarySvc_get();
    expect(second.success).toBe(true);
    expect(second.data.tabs).toEqual(expectedTab);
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

  it('appends rows into link-column and two-column rich-text tabs, deduplicates repeated submits, updates in place, validates inputs, adds tabs, and clears caches', () => {
    const store: Record<string, string> = {};
    const removeSpy = vi.fn((k: string) => { delete store[k]; });
    const putSpy = vi.fn((k: string, v: string) => { store[k] = v; });
    const getSpy = vi.fn((k: string) => store[k] || null);
    (globalThis as any).CacheService = { getScriptCache: () => ({ get: getSpy, put: putSpy, remove: removeSpy }) };
    (globalThis as any).PropertiesService = {
      getScriptProperties: () => ({ getProperty: (k: string) => (k === 'LIBRARY_SPREADSHEET_ID' ? 'lib-write-id' : null) }),
    };

    // Warm catalog cache
    LibraryService.LibrarySvc_get();
    expect(putSpy).toHaveBeenCalled();

    // 1. Append into tab with a Link column
    const addLinkRow = OperationRouter.routeOperation({
      operation: 'library.addRow',
      payload: {
        tab: 'Math',
        values: { Grade: 'Grade 2', Lesson: 'Subtraction', Link: 'https://www.canva.com/design/2' },
      },
    });
    expect(addLinkRow.success).toBe(true);
    expect(addLinkRow.data.row_number).toBe(5);
    expect(addLinkRow.data.row).toEqual(['Grade 2', '', 'Subtraction', '', 'https://www.canva.com/design/2', '']);
    expect(addLinkRow.data.links).toEqual([null, null, null, null, 'https://www.canva.com/design/2', null]);
    expect(removeSpy).toHaveBeenCalledWith(`${LibraryService.LIBRARY_TABS_CACHE_PREFIX}${LibraryProvider.getLibrarySpreadsheetId()}`);

    // 2. Repeated submit of the same row returns existing row without appending
    const repeatRes = OperationRouter.routeOperation({
      operation: 'library.addRow',
      payload: {
        tab: 'Math',
        values: { Grade: 'Grade 2', Lesson: 'Subtraction', Link: 'https://www.canva.com/design/2' },
      },
    });
    expect(repeatRes.success).toBe(true);
    expect(repeatRes.data.row_number).toBe(5);
    expect(LibraryService.LibrarySvc_list({ tab: 'Math' }).data.row_count).toBe(3);

    // 3. Append into two-column tab (Phonics) with a lesson link; text unchanged and rich-text link stored
    const addRichRow = OperationRouter.routeOperation({
      operation: 'library.addRow',
      payload: {
        tab: 'Phonics',
        values: { Level: 'Level 0', Lesson: 'Short A' },
        lesson_link: 'https://drive.google.com/file/d/short-a',
      },
    });
    expect(addRichRow.success).toBe(true);
    expect(addRichRow.data.row_number).toBe(2);
    expect(addRichRow.data.row).toEqual(['Level 0', 'Short A']);
    expect(addRichRow.data.links).toEqual([null, 'https://drive.google.com/file/d/short-a']);

    // Verify list reads back row_numbers and rich-text links
    const phonicsList = LibraryService.LibrarySvc_list({ tab: 'Phonics' });
    expect(phonicsList.data.row_numbers).toEqual([2]);
    expect(phonicsList.data.links).toEqual([[null, 'https://drive.google.com/file/d/short-a']]);

    // 4. Update a lesson name and link in place
    const updRich = OperationRouter.routeOperation({
      operation: 'library.updateRow',
      payload: {
        tab: 'Phonics',
        row_number: 2,
        values: { Lesson: 'Short A Revised' },
        lesson_link: 'https://www.canva.com/design/short-a-v2',
      },
    });
    expect(updRich.success).toBe(true);
    expect(updRich.data.row_number).toBe(2);
    expect(updRich.data.row).toEqual(['Level 0', 'Short A Revised']);
    expect(updRich.data.links).toEqual([null, 'https://www.canva.com/design/short-a-v2']);

    // 5. Reject unknown header and out-of-range row_number
    const badHeader = OperationRouter.routeOperation({
      operation: 'library.addRow',
      payload: { tab: 'Math', values: { UnknownCol: 'x' } },
    });
    expect(badHeader.success).toBe(false);
    expect(badHeader.code).toBe('VALIDATION_ERROR');

    const badRowNum = OperationRouter.routeOperation({
      operation: 'library.updateRow',
      payload: { tab: 'Math', row_number: 99, values: { Lesson: 'Nope' } },
    });
    expect(badRowNum.success).toBe(false);
    expect(badRowNum.code).toBe('VALIDATION_ERROR');
    expect(badRowNum.message).toContain('row_number');

    // 6. addTab creates header row and rejects duplicate or reserved names
    const addTabRes = OperationRouter.routeOperation({
      operation: 'library.addTab',
      payload: { name: 'Art', headers: ['Grade', 'Course', 'Lesson', 'Link'] },
    });
    expect(addTabRes.success).toBe(true);
    expect(addTabRes.data.name).toBe('Art');
    expect(addTabRes.data.headers).toEqual(['Grade', 'Course', 'Lesson', 'Link']);
    expect(LibraryService.LibrarySvc_list({ tab: 'Art' }).data.headers).toEqual(['Grade', 'Course', 'Lesson', 'Link']);

    const dupTab = OperationRouter.routeOperation({
      operation: 'library.addTab',
      payload: { name: 'math', headers: ['Lesson'] },
    });
    expect(dupTab.success).toBe(false);
    expect(dupTab.code).toBe('VALIDATION_ERROR');

    const reservedTab = OperationRouter.routeOperation({
      operation: 'library.addTab',
      payload: { name: 'Students', headers: ['Lesson'] },
    });
    expect(reservedTab.success).toBe(false);
    expect(reservedTab.code).toBe('VALIDATION_ERROR');
  });

  it('filters library.search by grade, course, and has_deck with accurate total_matches', () => {
    const filterSs = new MockSpreadsheet();
    const math = filterSs.insertSheet('Math');
    math.rows = [
      ['Grade', 'Course', 'Lesson', 'Link'],
      ['KG / Grade 1', 'Foundations / Core', 'Pattern Blocks', 'https://www.canva.com/design/p1'],
      ['Grade 1', 'Core', 'Pattern Matching', ''],
      ['Grade 2', 'Advanced', 'Pattern Algebra', 'https://www.canva.com/design/p2'],
    ];
    const noCourse = filterSs.insertSheet('Reading');
    noCourse.rows = [
      ['Grade', 'Lesson'],
      ['Grade 1', 'Pattern Story'],
    ];
    LibraryProvider.setMockLibrarySpreadsheet(filterSs);

    const byGrade = LibraryService.LibrarySvc_search({ query: 'pattern', grade: 'Grade 1' });
    expect(byGrade.success).toBe(true);
    expect(byGrade.data.total_matches).toBe(3);

    const byCourse = LibraryService.LibrarySvc_search({ query: 'pattern', course: 'Core' });
    expect(byCourse.success).toBe(true);
    expect(byCourse.data.total_matches).toBe(2);
    expect(byCourse.data.matches.every((m: any) => m.tab === 'Math')).toBe(true);

    const byDeck = LibraryService.LibrarySvc_search({ query: 'pattern', grade: 'Grade 1', has_deck: true });
    expect(byDeck.success).toBe(true);
    expect(byDeck.data.total_matches).toBe(1);
    expect(byDeck.data.matches[0].row[2]).toBe('Pattern Blocks');
  });

  it('includes every matching tab in broad >300 match searches and counts each match once', () => {
    const broadSs = new MockSpreadsheet();
    const tabA = broadSs.insertSheet('Phonics');
    const aRows: any[][] = [['Lesson']];
    for (let i = 1; i <= 250; i++) aRows.push([`Worksheet A${i}`]);
    tabA.rows = aRows;

    const tabB = broadSs.insertSheet('Reading');
    const bRows: any[][] = [['Lesson']];
    for (let i = 1; i <= 250; i++) bRows.push([`Worksheet B${i}`]);
    tabB.rows = bRows;

    const tabC = broadSs.insertSheet('Science');
    tabC.rows = [['Lesson'], ['Plants - Worksheet'], ['Rocks - Worksheet']];

    LibraryProvider.setMockLibrarySpreadsheet(broadSs);
    const res = LibraryService.LibrarySvc_search({ query: 'worksheet' });
    expect(res.success).toBe(true);
    expect(res.data.total_matches).toBe(502);
    expect(res.data.matches.length).toBe(300);
    expect(res.data.tab_counts).toEqual({ Phonics: 250, Reading: 250, Science: 2 });
    expect(res.data.matches[0].row_number).toBeGreaterThanOrEqual(2);
    const tabsInMatches = new Set(res.data.matches.map((m: any) => m.tab));
    expect(tabsInMatches.has('Phonics')).toBe(true);
    expect(tabsInMatches.has('Reading')).toBe(true);
    expect(tabsInMatches.has('Science')).toBe(true);

    const excludedRes = LibraryService.LibrarySvc_search({ query: 'worksheet', exclude_tabs: ['Phonics'] });
    expect(excludedRes.success).toBe(true);
    expect(excludedRes.data.total_matches).toBe(252);
    expect(excludedRes.data.tab_counts).toEqual({ Reading: 250, Science: 2 });

    const boot = LibraryService.LibrarySvc_get({ include_rows: true });
    expect(boot.success).toBe(true);
    expect(boot.data.initial_rows.tab).toBe('Phonics');
    expect(boot.data.initial_rows.row_count).toBe(250);

    const batchedBoot = LibraryService.LibrarySvc_get({ include_rows: true, limit: 50 });
    expect(batchedBoot.success).toBe(true);
    expect(batchedBoot.data.initial_rows.rows.length).toBe(50);
    expect(batchedBoot.data.initial_rows.row_count).toBe(250);
    expect(batchedBoot.data.initial_rows.has_more).toBe(true);

    const page2 = LibraryService.LibrarySvc_list({ tab: 'Phonics', offset: 50, limit: 100 });
    expect(page2.success).toBe(true);
    expect(page2.data.rows.length).toBe(100);
    expect(page2.data.row_numbers[0]).toBe(52);
    expect(page2.data.has_more).toBe(true);

    const page3 = LibraryService.LibrarySvc_list({ tab: 'Phonics', offset: 150, limit: 150 });
    expect(page3.success).toBe(true);
    expect(page3.data.rows.length).toBe(100);
    expect(page3.data.has_more).toBe(false);
  });

  it('returns exact filtered counts via library.count, library.get, and library.list without sending all rows, and caches counts', () => {
    const countSs = new MockSpreadsheet();
    const grammar = countSs.insertSheet('Grammar & Language');
    const gRows: any[][] = [['Grade', 'Level', 'Course', 'Lesson', 'Deck Link']];
    for (let i = 1; i <= 120; i++) {
      const grade = i <= 70 ? 'Grade 2' : (i <= 100 ? 'Grade 3' : '');
      const level = i % 2 === 0 ? 'Kids' : 'Teens';
      const course = i <= 50 ? 'Core' : 'Advanced';
      const deck = i <= 110 ? `https://www.canva.com/design/${i}` : '';
      gRows.push([grade, level, course, `Lesson ${i}`, deck]);
    }
    grammar.rows = gRows;
    LibraryProvider.setMockLibrarySpreadsheet(countSs);

    const cntAllDeck = OperationRouter.routeOperation({
      operation: 'library.count',
      payload: { tab: 'Grammar & Language', has_deck: true },
      spreadsheet: canonicalSs,
    });
    expect(cntAllDeck.success).toBe(true);
    expect(cntAllDeck.data).toEqual({ tab: 'Grammar & Language', total_count: 120, filtered_count: 110 });

    const cntGrade2Deck = OperationRouter.routeOperation({
      operation: 'library.count',
      payload: { tab: 'Grammar & Language', grade: 'Grade 2', has_deck: true },
      spreadsheet: canonicalSs,
    });
    expect(cntGrade2Deck.success).toBe(true);
    expect(cntGrade2Deck.data).toEqual({ tab: 'Grammar & Language', total_count: 120, filtered_count: 70 });

    const cntUnassigned = OperationRouter.routeOperation({
      operation: 'library.count',
      payload: { tab: 'Grammar & Language', grade: '__UNASSIGNED__', has_deck: false },
      spreadsheet: canonicalSs,
    });
    expect(cntUnassigned.success).toBe(true);
    expect(cntUnassigned.data).toEqual({ tab: 'Grammar & Language', total_count: 120, filtered_count: 20 });

    const boot = LibraryService.LibrarySvc_get({ include_rows: true, limit: 50, has_deck: true });
    expect(boot.success).toBe(true);
    expect(boot.data.initial_rows.rows.length).toBe(50);
    expect(boot.data.initial_rows.row_count).toBe(120);
    expect(boot.data.initial_rows.has_more).toBe(true);
    expect(boot.data.initial_rows.filtered_count).toBe(110);

    const listWithFilter = LibraryService.LibrarySvc_list({ tab: 'Grammar & Language', offset: 0, limit: 50, grade: 'Grade 2', has_deck: true });
    expect(listWithFilter.success).toBe(true);
    expect(listWithFilter.data.rows.length).toBe(50);
    expect(listWithFilter.data.filtered_count).toBe(70);
  });
});
