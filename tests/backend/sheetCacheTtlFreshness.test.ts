import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockSheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import { SheetCache_getRows } from '../../02-backend/apps-script/sheets/SheetCache.gs';
// @ts-ignore
import { SHEET_CACHE_SINGLE_KEY_MAX, SHEET_CACHE_TTL_SECONDS } from '../../02-backend/apps-script/sheets/SheetCacheChunks.gs';

function buildBigRows(): any[][] {
  const rows: any[][] = [['id', 'subject', 'payload']];
  for (let i = 0; i < 900; i++) {
    rows.push([`row_${i}`, 'Math', 'x'.repeat(140)]);
  }
  return rows;
}

describe('SheetCache TTL freshness enforcement via __t sidecar', () => {
  const T0 = new Date('2026-12-27T08:09:00.000Z').getTime();
  let mockCacheStore: Record<string, string>;

  function installNeverExpiringCache(withGetAll: boolean) {
    mockCacheStore = {};
    const cacheObj: Record<string, any> = {
      get: (key: string) => (key in mockCacheStore ? mockCacheStore[key] : null),
      put: (key: string, val: string, _ttl: number) => {
        mockCacheStore[key] = val;
      },
      remove: (key: string) => {
        delete mockCacheStore[key];
      },
    };
    if (withGetAll) {
      cacheObj.getAll = (keys: string[]) => {
        const out: Record<string, string> = {};
        for (const k of keys) {
          if (k in mockCacheStore) out[k] = mockCacheStore[k];
        }
        return out;
      };
      cacheObj.removeAll = (keys: string[]) => {
        for (const k of keys) delete mockCacheStore[k];
      };
    }
    (globalThis as any).CacheService = { getScriptCache: () => cacheObj };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    installNeverExpiringCache(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (globalThis as any).CacheService;
  });

  it('small sheet: serves cached rows at T0+299s and re-reads at T0+301s even when CacheService never expires', () => {
    const sheet = new MockSheet('Students', [
      ['student_id', 'subject'],
      ['STU_1', 'Math'],
    ]);
    const getDataSpy = vi.spyOn(sheet, 'getData');

    const r1 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1);
    expect(r1[1][1]).toBe('Math');
    expect(mockCacheStore['sheet_data_Students']).toBeDefined();
    expect(mockCacheStore['sheet_data_Students__t']).toBe(String(T0));

    sheet.rows[1][1] = 'Math (ZZ edit test)';

    vi.setSystemTime(T0 + 299 * 1000);
    delete (sheet as any)._cachedRows;
    const r2 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1);
    expect(r2[1][1]).toBe('Math');

    vi.setSystemTime(T0 + 301 * 1000);
    delete (sheet as any)._cachedRows;
    const r3 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(2);
    expect(r3[1][1]).toBe('Math (ZZ edit test)');
    expect(mockCacheStore['sheet_data_Students__t']).toBe(String(T0 + 301 * 1000));
  });

  it('chunked sheet (>95000 chars): serves cached rows at T0+299s and re-reads at T0+301s', () => {
    expect(SHEET_CACHE_TTL_SECONDS).toBe(300);
    const sheet = new MockSheet('BigStudents', buildBigRows());
    const getDataSpy = vi.spyOn(sheet, 'getData');

    const r1 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(r1).length).toBeGreaterThanOrEqual(SHEET_CACHE_SINGLE_KEY_MAX);
    expect(mockCacheStore['sheet_data_BigStudents__n']).toBeDefined();
    expect(mockCacheStore['sheet_data_BigStudents__t']).toBe(String(T0));

    sheet.rows[1][1] = 'Math (ZZ chunk edit)';

    vi.setSystemTime(T0 + 299 * 1000);
    delete (sheet as any)._cachedRows;
    const r2 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(1);
    expect(r2[1][1]).toBe('Math');

    vi.setSystemTime(T0 + 301 * 1000);
    delete (sheet as any)._cachedRows;
    const r3 = SheetCache_getRows(sheet) as any[][];
    expect(getDataSpy).toHaveBeenCalledTimes(2);
    expect(r3[1][1]).toBe('Math (ZZ chunk edit)');
    expect(mockCacheStore['sheet_data_BigStudents__t']).toBe(String(T0 + 301 * 1000));
  });

  it('treats missing or unparsable timestamps as a miss on both small and chunked sheets (with and without getAll)', () => {
    for (const withGetAll of [true, false]) {
      installNeverExpiringCache(withGetAll);
      const small = new MockSheet(`Small_${withGetAll}`, [['id', 'v'], ['1', 'old']]);
      const smallSpy = vi.spyOn(small, 'getData');
      SheetCache_getRows(small);
      expect(smallSpy).toHaveBeenCalledTimes(1);

      delete mockCacheStore[`sheet_data_Small_${withGetAll}__t`];
      small.rows[1][1] = 'fresh_missing';
      delete (small as any)._cachedRows;
      expect((SheetCache_getRows(small) as any[][])[1][1]).toBe('fresh_missing');
      expect(smallSpy).toHaveBeenCalledTimes(2);

      mockCacheStore[`sheet_data_Small_${withGetAll}__t`] = 'not-a-timestamp';
      small.rows[1][1] = 'fresh_corrupt';
      delete (small as any)._cachedRows;
      expect((SheetCache_getRows(small) as any[][])[1][1]).toBe('fresh_corrupt');
      expect(smallSpy).toHaveBeenCalledTimes(3);

      const big = new MockSheet(`Big_${withGetAll}`, buildBigRows());
      const bigSpy = vi.spyOn(big, 'getData');
      SheetCache_getRows(big);
      expect(bigSpy).toHaveBeenCalledTimes(1);
      expect(mockCacheStore[`sheet_data_Big_${withGetAll}__n`]).toBeDefined();

      mockCacheStore[`sheet_data_Big_${withGetAll}__t`] = 'invalid';
      big.rows[1][1] = 'chunk_fresh';
      delete (big as any)._cachedRows;
      expect((SheetCache_getRows(big) as any[][])[1][1]).toBe('chunk_fresh');
      expect(bigSpy).toHaveBeenCalledTimes(2);
    }
  });
});
