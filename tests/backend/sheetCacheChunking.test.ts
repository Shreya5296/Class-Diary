import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockSheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import { SheetCache_getRows, SheetCache_clear } from '../../02-backend/apps-script/sheets/SheetCache.gs';
// @ts-ignore
import { _putChunked, _getChunked, _clearChunked, SHEET_CACHE_SINGLE_KEY_MAX, SHEET_CACHE_TTL_SECONDS } from '../../02-backend/apps-script/sheets/SheetCacheChunks.gs';

function buildBigRows(): any[][] {
  const rows: any[][] = [['id', 'payload']];
  for (let i = 0; i < 900; i++) {
    rows.push([`row_${i}`, 'x'.repeat(140)]);
  }
  return rows;
}

describe('SheetCache big-sheet chunking (Fix 2a)', () => {
  let mockCacheStore: Record<string, string>;
  let putSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mockCacheStore = {};
    putSpy = vi.fn((key: string, val: string, _ttl: number) => {
      mockCacheStore[key] = val;
    });
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => mockCacheStore[key] || null,
        put: putSpy,
        remove: (key: string) => { delete mockCacheStore[key]; },
      }),
    };
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
  });

  it('1. caches a sheet bigger than 95000 chars in chunks (300s TTL) and the second read does not re-read the sheet', () => {
    const sheet = new MockSheet('BigSessions', buildBigRows());
    const getDataSpy = vi.spyOn(sheet, 'getData');

    const rows1 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1);
    const jsonLen = JSON.stringify(rows1).length;
    expect(jsonLen).toBeGreaterThanOrEqual(SHEET_CACHE_SINGLE_KEY_MAX);
    expect(mockCacheStore['sheet_data_BigSessions']).toBeUndefined(); // not the small single key
    expect(mockCacheStore['sheet_data_BigSessions__n']).toBeDefined();
    expect(Number(mockCacheStore['sheet_data_BigSessions__n'])).toBeGreaterThanOrEqual(2);
    expect(SHEET_CACHE_TTL_SECONDS).toBe(300);
    const ttlSeen = putSpy.mock.calls.find((c: any[]) => String(c[0]).includes('__0'))?.[2];
    expect(ttlSeen).toBe(300);

    // Second read: drop execution-local cache so it must come from chunked CacheService
    delete (sheet as any)._cachedRows;
    const rows2 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1); // no second sheet read
    expect(rows2.length).toBe(rows1.length);
    expect(rows2[1][0]).toBe('row_0');
  });

  it('2. Date cells survive the chunked CacheService round-trip', () => {
    const dateCell = new Date(2026, 10, 30, 0, 0, 0);
    const rows = buildBigRows();
    rows[1][1] = dateCell;
    const sheet = new MockSheet('BigDates', rows);

    const first = SheetCache_getRows(sheet) as any[][];
    expect(first[1][1] instanceof Date).toBe(true);
    expect(mockCacheStore['sheet_data_BigDates__n']).toBeDefined();

    delete (sheet as any)._cachedRows;
    const second = SheetCache_getRows(sheet) as any[][];
    expect(second[1][1] instanceof Date).toBe(true);
    expect(second[1][1].getTime()).toBe(dateCell.getTime());
  });

  it('3. SheetCache_clear removes the manifest and all chunks', () => {
    const sheet = new MockSheet('ClearMe', buildBigRows());
    SheetCache_getRows(sheet);
    expect(mockCacheStore['sheet_data_ClearMe__n']).toBeDefined();
    const n = Number(mockCacheStore['sheet_data_ClearMe__n']);
    for (let i = 0; i < n; i++) expect(mockCacheStore[`sheet_data_ClearMe__${i}`]).toBeDefined();

    SheetCache_clear('ClearMe');
    expect(mockCacheStore['sheet_data_ClearMe__n']).toBeUndefined();
    for (let i = 0; i < n; i++) expect(mockCacheStore[`sheet_data_ClearMe__${i}`]).toBeUndefined();
  });

  it('4. a missing chunk is treated as a cache miss and the sheet is read again', () => {
    const sheet = new MockSheet('MissingChunk', buildBigRows());
    SheetCache_getRows(sheet);
    const n = Number(mockCacheStore['sheet_data_MissingChunk__n']);
    expect(n).toBeGreaterThanOrEqual(2);
    delete mockCacheStore['sheet_data_MissingChunk__1']; // lose one chunk

    delete (sheet as any)._cachedRows;
    const getDataSpy = vi.spyOn(sheet, 'getData');
    const rows = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1); // fell back to a real sheet read
    expect(rows.length).toBe(901);
  });

  it('5. a write clears the cache so the next read sees fresh rows', () => {
    const sheet = new MockSheet('WriteThrough', buildBigRows());
    SheetCache_getRows(sheet);
    expect(mockCacheStore['sheet_data_WriteThrough__n']).toBeDefined();

    sheet.rows[1][1] = 'changed';
    SheetCache_clear(sheet);
    expect(mockCacheStore['sheet_data_WriteThrough__n']).toBeUndefined();

    delete (sheet as any)._cachedRows;
    const rows = SheetCache_getRows(sheet) as any[][];
    expect(rows[1][1]).toBe('changed');
  });

  it('6. chunk helpers are directly usable: put then get returns the joined payload, clear wipes it', () => {
    const sc = (globalThis as any).CacheService.getScriptCache();
    const payload = 'y'.repeat(200000);
    const count = _putChunked(sc, 'HelperSheet', payload);
    expect(count).toBeGreaterThanOrEqual(3);
    expect(_getChunked(sc, 'HelperSheet')).toBe(payload);
    _clearChunked(sc, 'HelperSheet');
    expect(_getChunked(sc, 'HelperSheet')).toBeNull();
  });
});
