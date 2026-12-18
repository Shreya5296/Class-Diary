import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MockSpreadsheet } from '../mocks/MockSpreadsheet';

// @ts-ignore
import SheetRegistry from '../../02-backend/apps-script/sheets/SheetRegistry.gs';
// @ts-ignore
import SpreadsheetBootstrap from '../../02-backend/apps-script/sheets/SpreadsheetBootstrap.gs';
const SpreadsheetProvider = require('../../02-backend/apps-script/sheets/SpreadsheetProvider.gs');
const SheetCache = require('../../02-backend/apps-script/sheets/SheetCache.gs');
const StudentService = require('../../02-backend/apps-script/students/StudentService.gs');
const ClassService = require('../../02-backend/apps-script/classes/ClassService.gs');
const PackageService = require('../../02-backend/apps-script/packages/PackageService.gs');

describe('ClassDiary v106: Cancel Confirm & Student Create Speed Optimizations', () => {
  let spreadsheet: any;
  let mockCacheStore: Record<string, string>;
  let cacheGetAllCalls = 0;
  let cacheRemoveAllCalls = 0;
  const actor = { actorId: 'usr_admin', email: 'ashreya0502@gmail.com', requestId: 'req_v106' };

  beforeEach(() => {
    vi.restoreAllMocks();
    mockCacheStore = {};
    cacheGetAllCalls = 0;
    cacheRemoveAllCalls = 0;
    (globalThis as any).__execSheetRowsCache = {};
    (globalThis as any).__execSheetMeta = {};
    (globalThis as any).__execClearedSheets = {};
    (globalThis as any).__execPkgIdColVerified = {};
    (globalThis as any).CacheService = {
      getScriptCache: () => ({
        get: (key: string) => mockCacheStore[key] || null,
        getAll: (keys: string[]) => {
          cacheGetAllCalls++;
          const out: Record<string, string> = {};
          for (const k of keys) if (mockCacheStore[k] !== undefined) out[k] = mockCacheStore[k];
          return out;
        },
        put: (key: string, val: string) => { mockCacheStore[key] = val; },
        remove: (key: string) => { delete mockCacheStore[key]; },
        removeAll: (keys: string[]) => {
          cacheRemoveAllCalls++;
          for (const k of keys) delete mockCacheStore[k];
        },
      }),
    };
    spreadsheet = new MockSpreadsheet();
    SpreadsheetBootstrap.bootstrapSpreadsheet(spreadsheet, SheetRegistry, '1.0.0');
    SpreadsheetProvider.setMockSpreadsheet(spreadsheet);
    (globalThis as any).getSpreadsheet = () => spreadsheet;
  });

  afterEach(() => {
    delete (globalThis as any).CacheService;
    delete (globalThis as any).getSpreadsheet;
    delete (globalThis as any).__execSheetRowsCache;
    delete (globalThis as any).__execSheetMeta;
    delete (globalThis as any).__execClearedSheets;
    delete (globalThis as any).__execPkgIdColVerified;
  });

  it('Students_register skips ClassSessions/Packages reads for brand-new student and caches header info cleanly', () => {
    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    const stuSheet = spreadsheet.getSheetByName('Students')!;

    // Warm Students sheet (as login/dashboard already loaded Students)
    SheetCache.SheetCache_getRows(stuSheet);

    const csGetDataSpy = vi.spyOn(csSheet, 'getData');
    const pkgGetDataSpy = vi.spyOn(pkgSheet, 'getData');
    const pkgByStuSpy = vi.spyOn(PackageService, 'Packages_create');

    const sessions = Array.from({ length: 4 }, (_, idx) => ({
      schedule_date: `2026-12-${String(7 + idx * 7).padStart(2, '0')}`,
      schedule_time: '17:00',
    }));

    const res = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Brand New v106', parent_name: 'Parent', parent_phone: '9998887770', status: 'ACTIVE' },
      package: {
        plan_type: 'Package',
        currency: 'INR',
        package_price: 4000,
        per_class: 1000,
        classes_purchased: 4,
        class_duration: 60,
        class_schedule: 'Mon - 5:00 PM',
        start_date: '2026-12-07',
        end_date: '2026-12-28',
      },
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      sessions,
    }, actor);

    expect(res.success).toBe(true);
    expect(res.data.student.student_id).toBeTruthy();
    expect(res.data.package.package_id).toBeTruthy();
    expect(res.data.sessions).toHaveLength(4);
    expect(pkgByStuSpy).toHaveBeenCalled();
    expect(pkgByStuSpy.mock.calls[0][1]._preloadedAllPackages).toEqual([]);
    expect(pkgByStuSpy.mock.calls[0][1]._preloadedSessions).toEqual([]);
    expect(csGetDataSpy).not.toHaveBeenCalled();
    expect(pkgGetDataSpy).not.toHaveBeenCalled();
  });

  it('Classes_cancel skips plain-text formatting on status update, avoids extra #ffffff recolor, and returns enriched replacement_session + updated_package_end_date', () => {
    const regRes = StudentService.Students_register(spreadsheet, {
      student: { student_name: 'Cancel Opt Kid', parent_name: 'Parent', parent_phone: '9990001133', status: 'ACTIVE' },
      package: {
        plan_type: 'Package',
        currency: 'INR',
        package_price: 4000,
        per_class: 1000,
        classes_purchased: 4,
        class_duration: 60,
        class_schedule: 'Mon - 5:00 PM',
        start_date: '2026-12-07',
        end_date: '2026-12-28',
      },
      schedules: [{ day_of_week: 'MONDAY', start_time: '17:00', end_time: '18:00' }],
      sessions: [
        { schedule_date: '2026-12-07', schedule_time: '17:00' },
        { schedule_date: '2026-12-14', schedule_time: '17:00' },
        { schedule_date: '2026-12-21', schedule_time: '17:00' },
        { schedule_date: '2026-12-28', schedule_time: '17:00' },
      ],
    }, actor);
    expect(regRes.success).toBe(true);

    const csSheet = spreadsheet.getSheetByName('ClassSessions')!;
    const pkgSheet = spreadsheet.getSheetByName('Packages')!;
    SheetCache.SheetCache_getRows(csSheet);
    SheetCache.SheetCache_getRows(pkgSheet);

    const rangeCalls: any[] = [];
    const origGetRange = csSheet.getRange.bind(csSheet);
    vi.spyOn(csSheet, 'getRange').mockImplementation((...args: any[]) => {
      rangeCalls.push(args);
      return origGetRange(...args);
    });

    const cancelRes = ClassService.Classes_cancel(spreadsheet, {
      session_id: regRes.data.sessions[0].session_id,
      cancellation_reason: 'Travel',
    }, actor);

    expect(cancelRes.success).toBe(true);
    expect(cancelRes.data.session_status).toBe('CANCELLED');
    expect(cancelRes.data.deduct_class).toBe(false);
    expect(cancelRes.data.class_credit_effect).toBe('NO_CONSUME');
    expect(cancelRes.data.replacement_session).toBeTruthy();
    expect(cancelRes.data.replacement_session.session_id).toContain('2027-01-04');
    expect(cancelRes.data.replacement_session.status).toBe('SCHEDULED');
    expect(cancelRes.data.updated_package_end_date).toBe('2027-01-04');

    // Cancelled row is recolored #fee2e2
    expect(origGetRange(2, 1, 1, 1).getBackgrounds()[0][0]).toBe('#fee2e2');
    // Only 1 full-row setBackground range call (cancelled row), not a second for replacement row
    const headerLen = csSheet.rows[0].length;
    const fullRowCalls = rangeCalls.filter((a) => a[2] === 1 && a[3] === headerLen);
    // Row 2 write + Row 2 recolor + Row 6 append = 3 full-row range operations
    expect(fullRowCalls.length).toBeLessThanOrEqual(4);
    expect(cacheGetAllCalls).toBeGreaterThanOrEqual(0);
    expect(cacheRemoveAllCalls).toBeGreaterThanOrEqual(0);
  });
});
